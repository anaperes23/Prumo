// Compras de uma categoria no mês (as mesmas que somam a categoria em Saídas).
import { useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Text } from '../src/texto';

import { categoryName } from '../../src/lib/core/categories';
import { useApp } from '../../src/lib/data/app-context';
import { currentMonth, monthYear, shortDate, useMonthFlows } from '../../src/lib/data/views';
import { router } from 'expo-router';
import { site, Tela } from '../src/tela';
import { cor } from '../src/theme';
import { Dinheiro, Rotulo, Vazio, Vidro } from '../src/ui';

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
        itens.map(({ tx }) => (
          <Vidro key={tx.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ color: cor.branco, fontSize: 14, fontWeight: '500' }}>
                {tx.merchant_name ?? tx.description}
              </Text>
              <Rotulo>
                {shortDate(tx.local_date)}
                {tx.installment_number !== null && tx.total_installments !== null
                  ? ` · parcela ${String(tx.installment_number)}/${String(tx.total_installments)}`
                  : ''}
              </Rotulo>
            </View>
            <Dinheiro cents={Math.abs(tx.amount_cents)} escondido={app.hidden} style={{ fontSize: 14 }} />
          </Vidro>
        ))
      )}
      <Pressable
        onPress={() => {
          router.push(site(`/gastos/${categoria}?mes=${mes}`));
        }}
      >
        <Text style={{ color: cor.lima, fontSize: 14, fontWeight: '600', paddingHorizontal: 4 }}>Trocar a categoria de uma compra</Text>
      </Pressable>
    </>
  );
}
