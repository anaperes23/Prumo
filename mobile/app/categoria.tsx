// Compras de uma categoria no mês (as mesmas que somam a categoria em Saídas), com troca de categoria.
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { TransactionRow } from '../../src/integrations/supabase/types';
import { CATEGORIES, categoryName } from '../../src/lib/core/categories';
import { useApp } from '../../src/lib/data/app-context';
import { currentMonth, monthYear, shortDate, useMonthFlows } from '../../src/lib/data/views';
import { acao } from '../src/api';
import { Tela } from '../src/tela';
import { Text } from '../src/texto';
import { cor } from '../src/theme';
import { Botao, Dinheiro, Rotulo, Vazio, Vidro } from '../src/ui';

export default function Categoria(): React.JSX.Element {
  const { id, mes } = useLocalSearchParams<{ id?: string; mes?: string }>();
  const categoria = typeof id === 'string' ? id : '';
  const mesEscolhido = typeof mes === 'string' && /^\d{4}-\d{2}$/u.test(mes) ? mes : currentMonth();
  return (
    <Tela voltar={categoryName(categoria)}>
      <Lista categoria={categoria} mes={mesEscolhido} />
    </Tela>
  );
}

function Lista({ categoria, mes }: Readonly<{ categoria: string; mes: string }>): React.JSX.Element {
  const app = useApp();
  const fluxos = useMonthFlows(mes);
  const itens = fluxos.spendingItems.filter((item) => item.category === categoria);
  const total = itens.reduce((soma, item) => soma + item.cents, 0);
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 }}>
        <Rotulo>{monthYear(mes)}</Rotulo>
        <Dinheiro cents={total} escondido={app.hidden} style={{ fontSize: 17, fontWeight: '600' }} />
      </View>
      {itens.length === 0 ? (
        <Vazio titulo="Nada por aqui" texto="Nenhuma transação nesta categoria no mês escolhido." />
      ) : (
        itens.map(({ tx }) => <Lancamento key={tx.id} tx={tx} escondido={app.hidden} meu={tx.user_id === app.userId} />)
      )}
    </>
  );
}

function Lancamento({ tx, escondido, meu }: Readonly<{ tx: TransactionRow; escondido: boolean; meu: boolean }>): React.JSX.Element {
  const queryClient = useQueryClient();
  const [aberto, setAberto] = useState(false);
  const [categoria, setCategoria] = useState(tx.category_id);
  const [sempre, setSempre] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [problema, setProblema] = useState('');
  const parcela =
    tx.installment_number !== null && tx.total_installments !== null ? ` · parcela ${String(tx.installment_number)}/${String(tx.total_installments)}` : '';

  async function salvar(): Promise<void> {
    setSalvando(true);
    setProblema('');
    const resposta = await acao<{ ok: boolean }>('recategorizar', { transactionId: tx.id, categoryId: categoria, always: sempre }).catch(() => null);
    if (resposta?.ok === true) {
      await queryClient.invalidateQueries();
      setAberto(false);
    } else {
      setProblema('Não deu para salvar agora. Tente de novo.');
    }
    setSalvando(false);
  }

  return (
    <Vidro>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14, fontWeight: '500' }}>
            {tx.merchant_name ?? tx.description}
          </Text>
          <Rotulo>
            {shortDate(tx.local_date)}
            {parcela}
          </Rotulo>
        </View>
        <Dinheiro cents={Math.abs(tx.amount_cents)} escondido={escondido} style={{ fontSize: 14 }} />
      </View>
      {!meu ? null : aberto ? (
        <View style={{ gap: 10 }}>
          <Rotulo>Categoria</Rotulo>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {CATEGORIES.map((c) => (
              <Pressable
                key={c.id}
                onPress={() => setCategoria(c.id)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 6,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: c.id === categoria ? cor.lima : 'rgba(255,255,255,0.25)',
                  backgroundColor: c.id === categoria ? cor.lima : 'transparent',
                }}
              >
                <Text style={{ fontSize: 12, color: c.id === categoria ? cor.tinta : cor.branco, fontWeight: c.id === categoria ? '600' : '400' }}>{c.name}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setSempre(!sempre)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: sempre ? cor.lima : cor.suave, backgroundColor: sempre ? cor.lima : 'transparent' }} />
            <Text style={{ color: cor.claro, fontSize: 12 }}>Sempre usar esta categoria para esta loja</Text>
          </Pressable>
          {problema === '' ? null : <Text style={{ color: cor.coral, fontSize: 13 }}>{problema}</Text>}
          <Botao titulo={salvando ? 'Salvando…' : 'Salvar'} desativado={salvando} onPress={() => void salvar()} />
        </View>
      ) : (
        <Pressable onPress={() => setAberto(true)}>
          <Text style={{ color: cor.lima, fontSize: 12 }}>Trocar categoria</Text>
        </Pressable>
      )}
    </Vidro>
  );
}
