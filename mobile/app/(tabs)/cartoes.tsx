// Cartões nativo: total em faturas, escolha do cartão, fatura atual, limite, parcelas e compras.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../src/texto';

import type { TransactionRow } from '../../../src/integrations/supabase/types';
import type { BillStatus, CardTransaction } from '../../../src/lib/core/cards';
import { upcomingBills } from '../../../src/lib/core/cards';
import { categoryName } from '../../../src/lib/core/categories';
import { monthOf, todayInSaoPaulo } from '../../../src/lib/core/dates';
import { formatCents } from '../../../src/lib/core/money';
import { useApp } from '../../../src/lib/data/app-context';
import type { CardView } from '../../../src/lib/data/views';
import { monthName, shortDate, useCards } from '../../../src/lib/data/views';
import { Tela } from '../../src/tela';
import { cor, raio } from '../../src/theme';
import { Dinheiro, LogoBanco, Nota, Rotulo, Vazio, Vidro } from '../../src/ui';

const STATUS: Readonly<Record<BillStatus, string>> = {
  aberta: 'Aberta',
  fechada: 'Fechada',
  paga: 'Paga',
  atrasada: 'Atrasada',
};

export default function Cartoes(): React.JSX.Element {
  return (
    <Tela abas>
      <Conteudo />
    </Tela>
  );
}

function Conteudo(): React.JSX.Element {
  const app = useApp();
  const cartoes = useCards();
  const [indice, setIndice] = useState(0);
  const cartao = cartoes[Math.min(indice, cartoes.length - 1)];
  const total = cartoes.reduce((soma, c) => soma + Math.max(0, c.billCents), 0);
  const proximo = cartoes
    .filter((c) => c.due !== null)
    .toSorted((x, y) => (x.due ?? '').localeCompare(y.due ?? ''))[0];

  if (cartao === undefined) {
    return <Vazio titulo="Nenhum cartão" texto="Os cartões de crédito aparecem aqui quando um banco com cartão estiver conectado." />;
  }
  return (
    <>
      <Vidro style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ gap: 2 }}>
          <Rotulo>
            Total em faturas · {cartoes.length} {cartoes.length === 1 ? 'cartão' : 'cartões'}
          </Rotulo>
          <Dinheiro cents={total} escondido={app.hidden} style={{ fontSize: 22, fontWeight: '600' }} />
        </View>
        {proximo === undefined ? null : (
          <View style={{ alignItems: 'flex-end' }}>
            <Rotulo>Próximo vencimento</Rotulo>
            <Text style={{ color: cor.branco, fontSize: 12, fontWeight: '600' }}>
              {shortDate(proximo.due)} · {proximo.bankName}
            </Text>
          </View>
        )}
      </Vidro>
      {cartoes.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {cartoes.map((c, i) => (
            <Pressable
              key={c.account.id}
              onPress={() => {
                setIndice(i);
              }}
              style={[estilos.chip, i === indice ? estilos.chipAtivo : null]}
            >
              <LogoBanco bank={c.bank} name={c.bankName} size="sm" />
              <Text style={{ color: cor.branco, fontSize: 13, fontWeight: '600' }}>
                {c.bankName} {c.account.number_last4 ?? ''}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <Detalhe
        key={cartao.account.id}
        cartao={cartao}
        escondido={app.hidden}
        posicao={`${String(Math.min(indice, cartoes.length - 1) + 1)} de ${String(cartoes.length)} ${cartoes.length === 1 ? 'cartão' : 'cartões'}`}
      />
    </>
  );
}

function paraTx(tx: TransactionRow): CardTransaction {
  return {
    localDate: tx.local_date,
    amountCents: tx.amount_cents,
    status: tx.status,
    billId: tx.bill_id,
    isCardPayment: tx.is_card_payment,
    installmentNumber: tx.installment_number,
    totalInstallments: tx.total_installments,
  };
}

function Par({ rotulo, cents, escondido, forte = false }: Readonly<{ rotulo: string; cents: number; escondido: boolean; forte?: boolean }>): React.JSX.Element {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <Text style={{ color: forte ? cor.branco : cor.suave, fontSize: 13, fontWeight: forte ? '600' : '400', flex: 1 }}>{rotulo}</Text>
      <Dinheiro cents={cents} escondido={escondido} style={{ fontSize: 13, fontWeight: forte ? '600' : '400' }} />
    </View>
  );
}

function Detalhe({ cartao, escondido, posicao }: Readonly<{ cartao: CardView; escondido: boolean; posicao: string }>): React.JSX.Element {
  const [explica, setExplica] = useState(false);
  const mes = monthOf(todayInSaoPaulo());
  const futuras = upcomingBills(cartao.upcoming.map(paraTx), cartao.recent.map(paraTx), cartao.openClosing, mes, 6).filter(
    (f) => f.cents > 0,
  );
  const anteriores = cartao.closedBills.filter(({ bill }) => bill.due_date !== cartao.due).slice(0, 6);
  const fundo = cartao.bank?.color ?? cor.violeta;
  const tinta = cartao.bank?.ink ?? cor.branco;
  const minimo = cartao.account.minimum_payment_cents;
  return (
    <>
      <View style={[estilos.plastico, { backgroundColor: fundo }]}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LogoBanco bank={cartao.bank} name={cartao.bankName} size="sm" />
            <Text style={{ color: tinta, fontWeight: '600' }}>{cartao.bank?.name ?? cartao.bankName}</Text>
          </View>
          <Text style={{ color: tinta, fontWeight: '600' }}>{cartao.account.brand ?? ''}</Text>
        </View>
        <Text style={{ color: tinta, fontSize: 17, letterSpacing: 3 }}>●●●● ●●●● ●●●● {cartao.account.number_last4 ?? '••••'}</Text>
        <Text style={{ color: tinta, opacity: 0.8, fontSize: 12 }}>
          {cartao.account.owner_name ?? cartao.account.name ?? ''} · {posicao}
        </Text>
      </View>

      <Vidro>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Rotulo>
            {cartao.status === 'aberta' ? 'Previsão da fatura de ' : 'Fatura de '}
            {monthName(monthOf(cartao.due ?? todayInSaoPaulo())).toLowerCase()}
          </Rotulo>
          <Text style={estilos.selo}>{STATUS[cartao.status]}</Text>
        </View>
        <Dinheiro cents={cartao.billCents} escondido={escondido} style={{ fontSize: 28, fontWeight: '600' }} />
        {cartao.lastTxDate === null ? null : <Text style={estilos.pilula}>Lançamentos até {shortDate(cartao.lastTxDate)}</Text>}
        {cartao.status === 'aberta' && cartao.expectedCents > 0 ? (
          <View style={estilos.caixa}>
            <Pressable
              onPress={() => {
                setExplica(!explica);
              }}
            >
              <Text style={{ color: cor.lima, fontSize: 12 }}>Como chegamos nesse valor {explica ? '▴' : '▾'}</Text>
            </Pressable>
            {explica ? (
              <View style={{ gap: 6, marginTop: 8 }}>
                <Par rotulo="Já lançado pelo banco" cents={cartao.postedCents} escondido={escondido} />
                <Par rotulo="Parcelas que entram no fechamento" cents={cartao.expectedCents} escondido={escondido} />
                <Par rotulo="Previsão" cents={cartao.billCents} escondido={escondido} forte />
                <Nota>
                  Compras recentes podem levar até 24 h para chegar. O valor final é o que o banco fecha no dia {shortDate(cartao.closing)}.
                </Nota>
              </View>
            ) : null}
          </View>
        ) : null}
        <Rotulo>
          Fecha {shortDate(cartao.closing)} · vence {shortDate(cartao.due)}
          {minimo === null ? '' : ` · mínimo ${escondido ? 'R$ •••' : formatCents(minimo)}`}
        </Rotulo>
        {cartao.status === 'aberta' ? null : (
          <View style={estilos.caixa}>
            <Par
              rotulo={`Próxima fatura (aberta)${cartao.openDue === null ? '' : ` · vence ${shortDate(cartao.openDue)}`}`}
              cents={cartao.openCents}
              escondido={escondido}
            />
          </View>
        )}
        {cartao.usage === null ? null : (
          <View style={{ gap: 6 }}>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.1)' }}>
              <View
                style={{
                  height: 8,
                  borderRadius: 4,
                  width: `${String(cartao.usage.ratio * 100)}%`,
                  backgroundColor: cartao.usage.high ? cor.coral : cor.lima,
                }}
              />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Rotulo>Limite usado {escondido ? '•••' : formatCents(cartao.usage.usedCents)}</Rotulo>
              <Rotulo>Disponível {escondido ? '•••' : formatCents(cartao.usage.availableCents)}</Rotulo>
            </View>
            <Nota>O limite usado inclui parcelas das próximas faturas.</Nota>
          </View>
        )}
      </Vidro>

      {anteriores.length === 0 && futuras.length === 0 ? null : (
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
          <Vidro style={{ flex: 1 }}>
            <Rotulo>Faturas anteriores</Rotulo>
            {anteriores.length === 0 ? <Nota>Nenhuma ainda.</Nota> : null}
            {anteriores.map(({ bill, status }) => (
              <View key={bill.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: cor.branco, fontSize: 14 }}>{monthName(monthOf(bill.due_date)).slice(0, 3)}</Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Dinheiro cents={bill.total_cents} escondido={escondido} style={{ fontSize: 13 }} />
                  <Text style={{ fontSize: 11, color: status === 'atrasada' ? cor.coral : status === 'paga' ? cor.lima : cor.suave }}>
                    {STATUS[status]}
                  </Text>
                </View>
              </View>
            ))}
          </Vidro>
          <Vidro style={{ flex: 1 }}>
            <Rotulo>Próximas parcelas</Rotulo>
            {futuras.length === 0 ? <Nota>Sem parcelas futuras.</Nota> : null}
            {futuras.map((f) => (
              <View key={f.month} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: cor.branco, fontSize: 14 }}>{monthName(f.month).slice(0, 3)}</Text>
                <Dinheiro cents={f.cents} escondido={escondido} style={{ fontSize: 13 }} />
              </View>
            ))}
          </Vidro>
        </View>
      )}

      <Compras compras={cartao.purchases} escondido={escondido} />
    </>
  );
}

const RECENTES = 5;

function Compras({ compras, escondido }: Readonly<{ compras: ReadonlyArray<TransactionRow>; escondido: boolean }>): React.JSX.Element {
  const [todas, setTodas] = useState(false);
  const mostradas = todas ? compras : compras.slice(0, RECENTES);
  return (
    <Vidro style={{ gap: 12 }}>
      <Rotulo>{todas ? `Todas as compras (${String(compras.length)})` : 'Compras recentes'}</Rotulo>
      {compras.length === 0 ? <Nota>Nenhuma compra recente.</Nota> : null}
      {mostradas.map((tx) => (
        <View key={tx.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14 }}>
              {tx.merchant_name ?? tx.description}
            </Text>
            <Rotulo>
              {shortDate(tx.local_date)} · {categoryName(tx.category_id)}
              {tx.installment_number !== null && tx.total_installments !== null
                ? ` · parcela ${String(tx.installment_number)}/${String(tx.total_installments)}`
                : ''}
            </Rotulo>
          </View>
          <Dinheiro cents={tx.amount_cents} escondido={escondido} style={{ fontSize: 14 }} />
        </View>
      ))}
      {compras.length > RECENTES ? (
        <Pressable
          onPress={() => {
            setTodas(!todas);
          }}
          style={estilos.verMais}
        >
          <Text style={{ color: cor.lima, fontWeight: '600', fontSize: 14 }}>
            {todas ? 'Ver menos' : `Ver mais (${String(compras.length - RECENTES)})`}
          </Text>
        </Pressable>
      ) : null}
    </Vidro>
  );
}

const estilos = StyleSheet.create({
  chip: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 6,
    paddingRight: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  chipAtivo: { borderWidth: 2, borderColor: cor.lima, backgroundColor: 'rgba(200,245,60,0.1)' },
  plastico: { borderRadius: raio.card, padding: 20, gap: 22 },
  selo: { color: cor.claro, fontSize: 11, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: 'hidden' },
  pilula: { alignSelf: 'flex-start', color: cor.claro, fontSize: 11, backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, overflow: 'hidden' },
  caixa: { backgroundColor: 'rgba(0,0,0,0.2)', borderRadius: raio.campo, paddingHorizontal: 12, paddingVertical: 8 },
  verMais: { height: 40, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
});
