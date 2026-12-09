// Every feature of the app has an on/off switch here. The code sets the starting value;
// the management panel can change it, and the app reads the result before showing a way in.

export const FEATURE_CODES = [
  "conectar",
  "conexao",
  "extrato",
  "limite",
  "dias",
  "dicas",
  "poupar",
  "assinaturas",
  "troca",
  "gastos",
  "contas",
  "cartoes",
  "investimentos",
  "metas",
  "assistente",
  "whatsapp",
] as const;

export type FeatureCode = (typeof FEATURE_CODES)[number];

export interface FeatureInfo {
  readonly code: FeatureCode;
  readonly name: string;
  readonly description: string;
  readonly enabledByDefault: boolean;
}

function feature(code: FeatureCode, name: string, description: string): FeatureInfo {
  return { code, name, description, enabledByDefault: true };
}

export const FEATURES: ReadonlyArray<FeatureInfo> = [
  feature("conectar", "Conectar banco", "Botões para adicionar um banco, no Início e no Perfil."),
  feature(
    "conexao",
    "Conexão direta com o banco",
    "Botão que liga a conta ao banco, na chegada e ao conectar um banco, sem enviar arquivo.",
  ),
  feature(
    "extrato",
    "Enviar extrato ou fatura",
    "Envio de arquivo de extrato ou fatura, na chegada e ao conectar um banco.",
  ),
  feature("limite", "Limite do dia", "Barras e limite por dia no cartão do saldo, no Início."),
  feature("dias", "Seus dias", "Tela com o gasto de cada dia da semana."),
  feature("dicas", "Recados do assistente", "Recados do Nick ou da Júlia no Início."),
  feature("poupar", "Poupar", "Aba Poupar e cartão Para poupar do Início."),
  feature("assinaturas", "Assinaturas", "Tela com as assinaturas do mês, aberta pela aba Poupar."),
  feature("troca", "Trocar empréstimo", "Ofertas de troca de empréstimo e o acompanhamento."),
  feature("gastos", "Raio-X", "Aba Raio-X, categorias e extrato completo."),
  feature("contas", "Contas bancárias", "Saldo de cada banco na tela Cartões e contas."),
  feature("cartoes", "Cartões de crédito", "Faturas no Início e na tela Cartões e contas."),
  feature("investimentos", "Investimentos", "Carteira na aba Futuro e resumo no Início."),
  feature("metas", "Metas", "Metas na aba Futuro."),
  feature("assistente", "Peça ao assistente", "Barra e tela de pedidos ao Nick ou à Júlia."),
  feature("whatsapp", "Prévia do WhatsApp", "Tela com exemplos das mensagens, aberta pelo Perfil."),
];

export type FeatureFlags = Readonly<Record<FeatureCode, boolean>>;

export interface SavedFeature {
  readonly code: string;
  readonly enabled: boolean;
}

export function isFeatureCode(text: string): text is FeatureCode {
  return FEATURES.some((item) => item.code === text);
}

// A choice saved by the panel wins; a feature nobody changed keeps the value set in code.
export function resolveFeatures(saved: ReadonlyArray<SavedFeature>): FeatureFlags {
  const chosen = new Map(saved.map((row) => [row.code, row.enabled]));
  const defaults = new Map(FEATURES.map((item) => [item.code, item.enabledByDefault]));
  const read = (code: FeatureCode): boolean => chosen.get(code) ?? defaults.get(code) ?? false;
  return {
    conectar: read("conectar"),
    conexao: read("conexao"),
    extrato: read("extrato"),
    limite: read("limite"),
    dias: read("dias"),
    dicas: read("dicas"),
    poupar: read("poupar"),
    assinaturas: read("assinaturas"),
    troca: read("troca"),
    gastos: read("gastos"),
    contas: read("contas"),
    cartoes: read("cartoes"),
    investimentos: read("investimentos"),
    metas: read("metas"),
    assistente: read("assistente"),
    whatsapp: read("whatsapp"),
  };
}

export const DEFAULT_FEATURES: FeatureFlags = resolveFeatures([]);

// Hidden features keep their screens and rules; only the ways into them disappear.
export function isFeatureVisible(flags: FeatureFlags, code: FeatureCode): boolean {
  return flags[code];
}
