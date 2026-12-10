// Bancos e instituições do Open Finance no Brasil: cor da marca, sigla e como reconhecer cada um.
// As cores são as cores públicas de cada marca; `ink` é a cor do texto em cima dela.
// Itaú usa o azul do logo: o laranja ficaria igual ao do Inter, lado a lado nos cartões.
export interface BankBrand {
  readonly id: string;
  readonly name: string;
  readonly short: string;
  readonly color: string;
  readonly ink: string;
  // Código do banco no sistema de pagamentos (COMPE), quando há.
  readonly code: string | null;
  // Trechos (sem acento, minúsculos) que identificam o banco em nomes de conta, cartão ou conector.
  readonly match: ReadonlyArray<string>;
}

const WHITE = "#FFFFFF";
const DARK = "#14123A";

export const BANKS: ReadonlyArray<BankBrand> = [
  {
    id: "nubank",
    name: "Nubank",
    short: "Nu",
    color: "#820AD1",
    ink: WHITE,
    code: "260",
    match: ["nubank", "nu pagamentos", "nu financeira"],
  },
  {
    id: "itau",
    name: "Itaú",
    short: "It",
    color: "#003A8C",
    ink: "#FF8A1F",
    code: "341",
    match: ["itau", "uniclass", "personnalite", "iti "],
  },
  {
    id: "inter",
    name: "Inter",
    short: "In",
    color: "#FF7A00",
    ink: DARK,
    code: "077",
    match: ["banco inter", "inter ", "inter&co", "bancointer"],
  },
  {
    id: "bradesco",
    name: "Bradesco",
    short: "Br",
    color: "#CC092F",
    ink: WHITE,
    code: "237",
    match: ["bradesco", "next "],
  },
  {
    id: "bb",
    name: "Banco do Brasil",
    short: "BB",
    color: "#FCFC30",
    ink: "#0038A8",
    code: "001",
    match: ["banco do brasil", "bb ", "ourocard"],
  },
  {
    id: "santander",
    name: "Santander",
    short: "Sa",
    color: "#EC0000",
    ink: WHITE,
    code: "033",
    match: ["santander"],
  },
  {
    id: "caixa",
    name: "Caixa",
    short: "Cx",
    color: "#005CA9",
    ink: WHITE,
    code: "104",
    match: ["caixa", "cef "],
  },
  {
    id: "c6",
    name: "C6 Bank",
    short: "C6",
    color: "#242424",
    ink: WHITE,
    code: "336",
    match: ["c6 bank", "c6bank", "c6 "],
  },
  {
    id: "btg",
    name: "BTG Pactual",
    short: "BTG",
    color: "#0D2240",
    ink: WHITE,
    code: "208",
    match: ["btg"],
  },
  {
    id: "xp",
    name: "XP",
    short: "XP",
    color: "#1D1D1B",
    ink: "#FFC709",
    code: "102",
    match: ["xp investimentos", "banco xp", "xp "],
  },
  {
    id: "original",
    name: "Banco Original",
    short: "Or",
    color: "#00A857",
    ink: WHITE,
    code: "212",
    match: ["original"],
  },
  {
    id: "picpay",
    name: "PicPay",
    short: "Pp",
    color: "#21C25E",
    ink: WHITE,
    code: "380",
    match: ["picpay"],
  },
  {
    id: "mercadopago",
    name: "Mercado Pago",
    short: "MP",
    color: "#00B1EA",
    ink: WHITE,
    code: "323",
    match: ["mercado pago", "mercadopago"],
  },
  {
    id: "pagbank",
    name: "PagBank",
    short: "Pg",
    color: "#00A868",
    ink: WHITE,
    code: "290",
    match: ["pagbank", "pagseguro"],
  },
  {
    id: "stone",
    name: "Stone",
    short: "St",
    color: "#00A868",
    ink: WHITE,
    code: "197",
    match: ["stone"],
  },
  {
    id: "sicoob",
    name: "Sicoob",
    short: "Sc",
    color: "#003641",
    ink: "#7DB61C",
    code: "756",
    match: ["sicoob"],
  },
  {
    id: "sicredi",
    name: "Sicredi",
    short: "Si",
    color: "#3FA110",
    ink: WHITE,
    code: "748",
    match: ["sicredi"],
  },
  {
    id: "banrisul",
    name: "Banrisul",
    short: "Bn",
    color: "#0060A9",
    ink: WHITE,
    code: "041",
    match: ["banrisul"],
  },
  {
    id: "safra",
    name: "Safra",
    short: "Sf",
    color: "#0D1E3F",
    ink: "#C9A961",
    code: "422",
    match: ["safra"],
  },
  {
    id: "neon",
    name: "Neon",
    short: "Ne",
    color: "#00D0FF",
    ink: DARK,
    code: "735",
    match: ["neon"],
  },
  {
    id: "will",
    name: "Will Bank",
    short: "Wi",
    color: "#FFE600",
    ink: DARK,
    code: "280",
    match: ["will bank", "willbank"],
  },
  {
    id: "agibank",
    name: "Agibank",
    short: "Ag",
    color: "#00AEEF",
    ink: WHITE,
    code: "121",
    match: ["agibank", "agiplan"],
  },
  {
    id: "pan",
    name: "Banco Pan",
    short: "Pa",
    color: "#00A3E0",
    ink: WHITE,
    code: "623",
    match: ["banco pan", "pan "],
  },
  {
    id: "bv",
    name: "Banco BV",
    short: "BV",
    color: "#1F3D99",
    ink: WHITE,
    code: "655",
    match: ["banco bv", "bv financeira", "votorantim"],
  },
  {
    id: "bmg",
    name: "Banco BMG",
    short: "BMG",
    color: "#FF6600",
    ink: DARK,
    code: "318",
    match: ["bmg"],
  },
  {
    id: "digio",
    name: "Digio",
    short: "Dg",
    color: "#0050FF",
    ink: WHITE,
    code: "335",
    match: ["digio"],
  },
  {
    id: "daycoval",
    name: "Daycoval",
    short: "Dy",
    color: "#004B87",
    ink: WHITE,
    code: "707",
    match: ["daycoval"],
  },
  {
    id: "mercantil",
    name: "Mercantil",
    short: "Me",
    color: "#003B7A",
    ink: WHITE,
    code: "389",
    match: ["mercantil"],
  },
  {
    id: "cora",
    name: "Cora",
    short: "Co",
    color: "#FE3E6D",
    ink: WHITE,
    code: "403",
    match: ["cora "],
  },
  {
    id: "rico",
    name: "Rico",
    short: "Ri",
    color: "#FF5A00",
    ink: WHITE,
    code: null,
    match: ["rico "],
  },
  {
    id: "modal",
    name: "Modal",
    short: "Mo",
    color: "#0E1C36",
    ink: WHITE,
    code: "746",
    match: ["modal"],
  },
  {
    id: "ailos",
    name: "Ailos",
    short: "Ai",
    color: "#00A3AD",
    ink: WHITE,
    code: "085",
    match: ["ailos"],
  },
  {
    id: "magalu",
    name: "Magalu",
    short: "Mg",
    color: "#0086FF",
    ink: WHITE,
    code: null,
    match: ["magalu", "luizacred"],
  },
];

// Conectores que juntam vários bancos ou são de teste: o nome deles não diz qual é o banco.
const AGGREGATORS = ["meupluggy", "meu pluggy", "sandbox", "pluggy"];

function plain(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replaceAll(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9&]+/gu, " ")
    .trim()} `;
}

export function isAggregator(connectorName: string | null): boolean {
  const name = plain(connectorName ?? "");
  return AGGREGATORS.some((key) => name.includes(key));
}

// Banco de um texto (nome da conta, do cartão ou do conector); null quando não reconhece.
export function bankFromText(text: string | null): BankBrand | null {
  if (text === null || text.trim() === "") {
    return null;
  }
  const name = plain(text);
  for (const bank of BANKS) {
    if (bank.match.some((key) => name.includes(` ${key.trim()} `))) {
      return bank;
    }
  }
  return null;
}

// Banco de uma conta. No MeuPluggy um mesmo item traz contas de um só banco, então um cartão
// sem o banco no nome (ex.: "PLATINUM") herda o banco da conta corrente do mesmo item.
export function bankOfAccount(
  account: { readonly name: string | null; readonly item_id: string },
  sameItemAccountNames: ReadonlyArray<string | null>,
  connectorName: string | null,
): BankBrand | null {
  const fromItem =
    sameItemAccountNames.map((name) => bankFromText(name)).find((bank) => bank !== null) ?? null;
  const fromConnector = isAggregator(connectorName) ? null : bankFromText(connectorName);
  return fromConnector ?? fromItem ?? bankFromText(account.name);
}

// Sigla de quem não é reconhecido: as duas primeiras letras do nome.
export function fallbackShort(name: string): string {
  const clean = name.trim();
  return clean === ""
    ? "?"
    : clean.slice(0, 2).charAt(0).toUpperCase() + clean.slice(1, 2).toLowerCase();
}
