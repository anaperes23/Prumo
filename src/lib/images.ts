// Banco de imagens do app: os arquivos ficam em public/imagens e vão junto no build.

export const AGENT_IMAGES: Readonly<Record<"julia" | "nick", string>> = {
  julia: "/imagens/agentes/julia/avatar.jpg",
  nick: "/imagens/agentes/nick/avatar.jpg",
};

// Id do banco (src/lib/core/banks.ts) → arquivo em public/imagens/bancos.
const BANK_FILES: ReadonlyMap<string, string> = new Map([
  ["nubank", "Nubank.png"],
  ["itau", "Itau.png"],
  ["inter", "Inter.png"],
  ["bradesco", "Bradesco.png"],
  ["bb", "Banco_do_Brasil.png"],
  ["santander", "Santander.png"],
  ["caixa", "Caixa.png"],
  ["c6", "C6_Bank.png"],
  ["btg", "BTG_Pactual.png"],
  ["xp", "XP_Investimentos.png"],
  ["original", "Banco_Original.png"],
  ["picpay", "PicPay.png"],
  ["mercadopago", "Mercado_Pago.png"],
  ["pagbank", "PagBank.png"],
  ["stone", "Stone.png"],
  ["sicoob", "Sicoob.png"],
  ["sicredi", "Sicredi.png"],
  ["banrisul", "Banrisul.png"],
  ["safra", "Safra.png"],
  ["neon", "Neon.png"],
  ["agibank", "Agibank.png"],
  ["pan", "Banco_Pan.png"],
  ["bv", "BV.png"],
  ["bmg", "BMG.png"],
  ["digio", "Digio.png"],
  ["daycoval", "Daycoval.png"],
  ["mercantil", "Mercantil.png"],
  ["cora", "Cora.png"],
  ["ailos", "Ailos.png"],
  ["magalu", "MagaluPay.png"],
]);

export function bankLogo(bankId: string): string | null {
  const file = BANK_FILES.get(bankId);
  return file === undefined ? null : `/imagens/bancos/${file}`;
}
