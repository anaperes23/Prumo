// Ícone de cada categoria do Prumo, num círculo com a cor da categoria (listas de compras).
import {
  ArrowLeftRight,
  BookOpen,
  Car,
  CircleDollarSign,
  CreditCard,
  Gift,
  HeartPulse,
  House,
  Landmark,
  Popcorn,
  Receipt,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
  Wrench,
} from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

const ICONES: Readonly<Record<string, { icone: LucideIcon; cor: string }>> = {
  alimentacao: { icone: UtensilsCrossed, cor: '#FF9F6B' },
  mercado: { icone: ShoppingCart, cor: '#7BD88F' },
  transporte: { icone: Car, cor: '#6BB8FF' },
  moradia: { icone: House, cor: '#C79BFF' },
  saude: { icone: HeartPulse, cor: '#FF7A8A' },
  educacao: { icone: BookOpen, cor: '#FFD36B' },
  compras: { icone: ShoppingBag, cor: '#FF8AD8' },
  assinaturas: { icone: Repeat, cor: '#8F8CFF' },
  lazer: { icone: Popcorn, cor: '#FFB86B' },
  servicos: { icone: Wrench, cor: '#9EC5D6' },
  impostos: { icone: Receipt, cor: '#D6B49E' },
  seguros: { icone: ShieldCheck, cor: '#6BE0D0' },
  emprestimos: { icone: Landmark, cor: '#FF9B9B' },
  doacoes: { icone: Gift, cor: '#E3A6FF' },
  receitas: { icone: CircleDollarSign, cor: '#D4F25A' },
  investimentos: { icone: TrendingUp, cor: '#D4F25A' },
  transferencias: { icone: ArrowLeftRight, cor: '#9AA7FF' },
  pagamento_fatura: { icone: CreditCard, cor: '#B7B4D9' },
};
const PADRAO = { icone: Sparkles, cor: '#B7B4D9' };

export function IconeCategoria({ categoria, tamanho = 38 }: Readonly<{ categoria: string | null; tamanho?: number }>): React.JSX.Element {
  const { icone: Icone, cor } = (categoria === null ? undefined : ICONES[categoria]) ?? PADRAO;
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: tamanho / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: `${cor}26`,
        borderWidth: 1,
        borderColor: `${cor}40`,
      }}
    >
      <Icone size={tamanho * 0.47} color={cor} />
    </View>
  );
}
