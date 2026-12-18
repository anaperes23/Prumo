// Faturas no Início como uma carteira: os cartões de cada banco aparecem por cima, com a cor e
// o logo do banco e o final do número, e o bolso da carteira guarda o total das faturas.
import { View } from 'react-native';

import type { BankBrand } from '../../src/lib/core/banks';
import { Text } from './texto';
import { cor, raio } from './theme';
import { LogoBanco } from './ui';

export interface CartaoNaCarteira {
  readonly id: string;
  readonly banco: BankBrand | null;
  readonly nome: string;
  readonly final: string | null;
}

const FAIXA = 46;
const SOBREPOE = 12;
const MAXIMO = 4;

export function Carteira({ cartoes, children }: Readonly<{ cartoes: ReadonlyArray<CartaoNaCarteira>; children: React.ReactNode }>): React.JSX.Element {
  const mostrados = cartoes.slice(0, MAXIMO);
  const frente = mostrados.at(-1);
  return (
    <View style={{ borderRadius: 28, backgroundColor: '#2a2740', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', padding: 12, paddingBottom: 0, overflow: 'hidden' }}>
      <View style={{ paddingHorizontal: 6 }}>
        {mostrados.map((c, i) => (
          <View
            key={c.id}
            style={{
              height: FAIXA + SOBREPOE,
              marginTop: i === 0 ? 0 : -SOBREPOE,
              borderRadius: 16,
              backgroundColor: c.banco?.color ?? cor.violeta,
              flexDirection: 'row',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingTop: 11,
              shadowColor: '#000',
              shadowOpacity: 0.35,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: -2 },
            }}
          >
            <LogoBanco bank={c.banco} name={c.nome} size="xs" />
            <Text style={{ color: c.banco?.ink ?? cor.branco, fontSize: 19, fontWeight: '600', letterSpacing: 1 }}>•••• {c.final ?? ''}</Text>
          </View>
        ))}
      </View>
      {/* Bolso da carteira, com a lingueta do cartão da frente. */}
      <View style={{ marginTop: -SOBREPOE, marginHorizontal: -12, backgroundColor: '#1d1b30', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 18, paddingTop: 30, paddingBottom: 18, gap: 4 }}>
        <View
          style={{
            position: 'absolute',
            top: -1,
            alignSelf: 'center',
            left: '50%',
            marginLeft: -34,
            width: 68,
            height: 22,
            borderBottomLeftRadius: 34,
            borderBottomRightRadius: 34,
            backgroundColor: frente?.banco?.color ?? cor.violeta,
          }}
        />
        {children}
      </View>
    </View>
  );
}

// Só para cartões sem fatura nenhuma: evita um bolso vazio.
export const ALTURA_FAIXA = FAIXA;
export const RAIO = raio.card;
