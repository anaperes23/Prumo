// Banco de imagens do app: arquivos em public/imagens (ver public/imagens/README.md).
// Quando o arquivo ainda não existe, quem usa mostra um substituto (ex.: a inicial do nome).
export const AGENT_IMAGES: Readonly<Record<"julia" | "nick", string>> = {
  julia: "/imagens/agentes/julia/avatar.png",
  nick: "/imagens/agentes/nick/avatar.png",
};

// Logo de um banco pelo id da tabela src/lib/core/banks.ts (ex.: "itau" → /imagens/bancos/itau.png).
export function bankLogo(bankId: string): string {
  return `/imagens/bancos/${bankId}.png`;
}
