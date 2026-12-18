// Atividades nativa: lembretes e lançamentos dos últimos 60 dias, com busca e filtros.
import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { ArrowDownLeft, ArrowUpRight, Bell, Check, CreditCard, Search, TrendingUp } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import type { TransactionRow } from '../../src/integrations/supabase/types';
import type { BankBrand } from '../../src/lib/core/banks';
import { categoryName } from '../../src/lib/core/categories';
import { addDays, todayInSaoPaulo } from '../../src/lib/core/dates';
import { inflowGroup, outflowCents, outflowGroup, toFlowTransaction } from '../../src/lib/core/flows';
import { formatCents } from '../../src/lib/core/money';
import { firstName, personName, useApp, useOwners } from '../../src/lib/data/app-context';
import { accountsOptions, itemsOptions, remindersOptions, transactionsOptions } from '../../src/lib/data/queries';
import { accountBank, shortDate } from '../../src/lib/data/views';
import { supabase } from '../src/supabase';
import { Tela } from '../src/tela';
import { Text } from '../src/texto';
import { cor } from '../src/theme';
import { LogoBanco, Rotulo, separador, Vidro } from '../src/ui';

const FILTROS = [
  { id: 'todas', nome: 'Todas' },
  { id: 'entrada', nome: 'Entradas' },
  { id: 'saida', nome: 'Saídas' },
  { id: 'pagamento', nome: 'Pagamentos' },
  { id: 'investimento', nome: 'Investimentos' },
] as const;
type Filtro = (typeof FILTROS)[number]['id'];
type Tipo = Exclude<Filtro, 'todas'>;

const DIAS = 60;

const ICONES = { entrada: ArrowDownLeft, saida: ArrowUpRight, pagamento: CreditCard, investimento: TrendingUp } as const;

interface Atividade {
  readonly tx: TransactionRow;
  readonly tipo: Tipo;
  readonly cents: number;
  readonly banco: string;
  readonly marca: BankBrand | null;
}

function tipoDe(tx: TransactionRow, tipos: ReadonlyMap<string, string>): Tipo | null {
  if (tx.is_card_payment || tx.category_id === 'pagamento_fatura') {
    return 'pagamento';
  }
  if (tx.category_id === 'investimentos') {
    return 'investimento';
  }
  const fluxo = toFlowTransaction(tx, tipos);
  if (inflowGroup(fluxo) !== null) {
    return 'entrada';
  }
  if (fluxo.accountType === 'CREDIT' && tx.amount_cents > 0) {
    return 'saida';
  }
  return outflowGroup(fluxo) === null ? null : 'saida';
}

function tituloDoDia(data: string, hoje: string): string {
  if (data === hoje) {
    return 'Hoje';
  }
  if (data === addDays(hoje, -1)) {
    return 'Ontem';
  }
  return shortDate(data);
}

function simples(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase();
}

function filtroInicial(valor: string | undefined): Filtro {
  return FILTROS.find((f) => f.id === valor)?.id ?? 'todas';
}

export default function Atividades(): React.JSX.Element {
  const { filtro } = useLocalSearchParams<{ filtro?: string }>();
  return (
    <Tela voltar="Atividades">
      <Lista inicial={filtroInicial(typeof filtro === 'string' ? filtro : undefined)} />
    </Tela>
  );
}

function Lista({ inicial }: Readonly<{ inicial: Filtro }>): React.JSX.Element {
  const app = useApp();
  const queryClient = useQueryClient();
  const hoje = todayInSaoPaulo();
  const [filtro, setFiltro] = useState<Filtro>(inicial);
  const [busca, setBusca] = useState('');
  const donos = useOwners('gastos');
  const { data: itens } = useSuspenseQuery(itemsOptions(donos));
  const { data: contas } = useSuspenseQuery(accountsOptions(donos));
  const { data: linhas } = useSuspenseQuery(
    transactionsOptions({ owners: donos, fromDate: addDays(hoje, -DIAS), toDate: hoje, accountIds: null, categoryId: null }),
  );
  const { data: lembretes } = useSuspenseQuery(remindersOptions(app.userId));

  // Abrir a tela marca os avisos como lidos (apaga o ponto do sininho).
  useEffect(() => {
    void supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', app.userId)
      .is('read_at', null)
      .then(() => queryClient.invalidateQueries({ queryKey: ['unread', app.userId] }));
  }, [app.userId, queryClient]);

  const tipos = new Map(contas.map((c) => [c.id, c.type]));
  const marcaDe = new Map(contas.map((c) => [c.id, accountBank(c, contas, itens)]));
  const atividades: Array<Atividade> = linhas.flatMap((tx) => {
    const tipo = tipoDe(tx, tipos);
    if (tipo === null || tx.local_date > hoje) {
      return [];
    }
    const fluxo = toFlowTransaction(tx, tipos);
    const cents =
      tipo === 'entrada'
        ? tx.amount_cents
        : tipo === 'saida'
          ? -(fluxo.accountType === 'CREDIT' ? tx.amount_cents : outflowCents(fluxo))
          : fluxo.accountType === 'BANK'
            ? tx.amount_cents
            : -Math.abs(tx.amount_cents);
    const marca = tx.account_id === null ? null : (marcaDe.get(tx.account_id) ?? null);
    const conta = tx.account_id === null ? undefined : contas.find((c) => c.id === tx.account_id);
    const banco = tx.account_id === null ? 'Anotação' : (marca?.name ?? conta?.name ?? 'Banco');
    return [{ tx, tipo, cents, banco, marca }];
  });
  const consulta = simples(busca.trim());
  const mostradas = atividades.filter(
    (a) =>
      (filtro === 'todas' || a.tipo === filtro) &&
      (consulta === '' ||
        simples(`${a.tx.merchant_name ?? ''} ${a.tx.description} ${categoryName(a.tx.category_id)} ${a.banco} ${formatCents(Math.abs(a.cents))}`).includes(
          consulta,
        )),
  );
  const dias = Array.from(new Set(mostradas.map((a) => a.tx.local_date)));

  async function feito(id: string): Promise<void> {
    await supabase.from('reminders').update({ done_at: new Date().toISOString() }).eq('id', id);
    await queryClient.invalidateQueries({ queryKey: ['reminders', app.userId] });
  }

  return (
    <>
      <View style={estilos.busca}>
        <Search size={18} color={cor.suave} />
        <TextInput
          value={busca}
          onChangeText={setBusca}
          placeholder="Buscar por nome, valor ou banco"
          placeholderTextColor={cor.suave}
          style={{ flex: 1, color: cor.branco, fontSize: 14, fontFamily: 'Inter_400Regular' }}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FILTROS.map((f) => (
          <Pressable key={f.id} onPress={() => setFiltro(f.id)} style={[estilos.filtro, f.id === filtro ? estilos.filtroAtivo : null]}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: f.id === filtro ? cor.tinta : cor.branco }}>{f.nome}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {lembretes.length === 0 || filtro !== 'todas' ? null : (
        <Vidro>
          <Rotulo>Lembretes</Rotulo>
          {lembretes.slice(0, 5).map((l) => (
            <View key={l.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={[estilos.icone, { backgroundColor: 'rgba(200,245,60,0.15)' }]}>
                <Bell size={16} color={cor.lima} />
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>
                  {l.title}
                </Text>
                <Rotulo>
                  {l.monthly_day === null
                    ? `${tituloDoDia(l.due_date, hoje)} · ${l.due_time.slice(0, 5)}`
                    : `Todo dia ${String(l.monthly_day)} · ${l.due_time.slice(0, 5)}`}
                </Rotulo>
              </View>
              <Pressable onPress={() => void feito(l.id)} style={estilos.check}>
                <Check size={16} color={cor.branco} />
              </Pressable>
            </View>
          ))}
        </Vidro>
      )}

      {dias.length === 0 ? (
        <Text style={{ color: cor.suave, fontSize: 14, textAlign: 'center', paddingVertical: 40 }}>Nenhuma atividade com esse filtro.</Text>
      ) : null}
      {dias.map((dia) => (
        <View key={dia} style={{ gap: 6 }}>
          <Text style={{ color: cor.branco, fontSize: 15, fontWeight: '600', fontFamily: 'display', paddingHorizontal: 4, paddingTop: 8 }}>
            {tituloDoDia(dia, hoje)}
          </Text>
          <Vidro style={{ paddingVertical: 2, gap: 0 }}>
            {mostradas
              .filter((a) => a.tx.local_date === dia)
              .map((a) => {
                const Icone = ICONES[a.tipo];
                return (
                  <View key={a.tx.id} style={[separador, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }]}>
                    <View style={estilos.icone}>
                      <Icone size={18} color={cor.branco} />
                      {a.marca === null ? null : (
                        <View style={{ position: 'absolute', right: -4, bottom: -4 }}>
                          <LogoBanco bank={a.marca} name={a.banco} size="xs" ring />
                        </View>
                      )}
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14, fontWeight: '600' }}>
                        {a.tx.merchant_name ?? a.tx.description}
                      </Text>
                      <Text numberOfLines={1} style={{ color: cor.suave, fontSize: 12 }}>
                        {categoryName(a.tx.category_id)} · {a.banco}
                        {donos.length > 1 ? ` · ${a.tx.user_id === app.userId ? 'Você' : firstName(personName(app.sharing.people, a.tx.user_id))}` : ''}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: 'display', fontWeight: '600', fontSize: 14, color: a.cents >= 0 ? cor.lima : cor.coral }}>
                      {app.hidden ? 'R$ •••' : `${a.cents >= 0 ? '+' : '−'}${formatCents(Math.abs(a.cents))}`}
                    </Text>
                  </View>
                );
              })}
          </Vidro>
        </View>
      ))}
    </>
  );
}

const estilos = StyleSheet.create({
  busca: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: cor.vidroBorda,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  filtro: { height: 38, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', justifyContent: 'center' },
  filtroAtivo: { backgroundColor: cor.lima, borderColor: cor.lima },
  icone: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  check: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
});
