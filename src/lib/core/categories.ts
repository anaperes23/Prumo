// As 15 categorias de gasto do Prumo e o mapa a partir das categorias da Pluggy.
// A Pluggy manda o nome da categoria em inglês (campo `category`); comparamos sem caixa e sem acento.
export type CategoryId =
  | "alimentacao"
  | "mercado"
  | "transporte"
  | "moradia"
  | "saude"
  | "educacao"
  | "compras"
  | "assinaturas"
  | "lazer"
  | "servicos"
  | "impostos"
  | "seguros"
  | "emprestimos"
  | "doacoes"
  | "outros"
  | "receitas"
  | "investimentos"
  | "transferencias"
  | "pagamento_fatura";

export interface CategoryInfo {
  readonly id: CategoryId;
  readonly name: string;
  readonly spending: boolean;
}

export const CATEGORIES: ReadonlyArray<CategoryInfo> = [
  { id: "alimentacao", name: "Alimentação", spending: true },
  { id: "mercado", name: "Mercado", spending: true },
  { id: "transporte", name: "Transporte", spending: true },
  { id: "moradia", name: "Moradia", spending: true },
  { id: "saude", name: "Saúde", spending: true },
  { id: "educacao", name: "Educação", spending: true },
  { id: "compras", name: "Compras", spending: true },
  { id: "assinaturas", name: "Assinaturas", spending: true },
  { id: "lazer", name: "Lazer", spending: true },
  { id: "servicos", name: "Serviços", spending: true },
  { id: "impostos", name: "Impostos e taxas", spending: true },
  { id: "seguros", name: "Seguros", spending: true },
  { id: "emprestimos", name: "Empréstimos", spending: true },
  { id: "doacoes", name: "Doações e apostas", spending: true },
  { id: "outros", name: "Outros", spending: true },
  { id: "receitas", name: "Receitas", spending: false },
  { id: "investimentos", name: "Investimentos", spending: false },
  { id: "transferencias", name: "Transferências", spending: false },
  { id: "pagamento_fatura", name: "Pagamento de fatura", spending: false },
];

const BY_ID = new Map(CATEGORIES.map((category) => [category.id, category]));

export function categoryName(id: string): string {
  const found = CATEGORIES.find((category) => category.id === id);
  return found === undefined ? "Outros" : found.name;
}

export function isCategoryId(value: string): value is CategoryId {
  return CATEGORIES.some((category) => category.id === value);
}

export function countsAsSpending(id: CategoryId): boolean {
  return BY_ID.get(id)?.spending ?? true;
}

// Proposta aprovada no compilado; conferir os nomes com GET /categories no sandbox.
const PLUGGY_TO_PRUMO: ReadonlyArray<readonly [CategoryId, ReadonlyArray<string>]> = [
  ["pagamento_fatura", ["credit card payment"]],
  [
    "transferencias",
    [
      "same person transfer",
      "transfers",
      "transfer - pix",
      "transfer - ted",
      "transfer - doc",
      "transfer - internal",
      "transfer - cash",
    ],
  ],
  [
    "investimentos",
    [
      "investments",
      "automatic investment",
      "fixed income",
      "mutual funds",
      "variable income",
      "margin",
      "pension",
    ],
  ],
  [
    "receitas",
    [
      "income",
      "salary",
      "retirement",
      "entrepreneurial activities",
      "government aid",
      "non-recurring income",
      "interests",
    ],
  ],
  ["alimentacao", ["food and drinks", "eating out", "food delivery", "restaurants", "bars"]],
  ["mercado", ["groceries", "supermarket"]],
  [
    "transporte",
    [
      "transportation",
      "taxi and ride-hailing",
      "public transportation",
      "car rental",
      "bicycle",
      "gas stations",
      "parking",
      "tolls",
      "vehicle maintenance",
      "vehicle insurance",
      "automotive",
    ],
  ],
  [
    "moradia",
    [
      "housing",
      "rent",
      "real estate",
      "utilities",
      "water",
      "electricity",
      "gas",
      "internet",
      "mobile",
      "telephone",
      "houseware",
      "home improvement",
    ],
  ],
  [
    "saude",
    [
      "health care",
      "health",
      "pharmacy",
      "hospital clinics and labs",
      "dentist",
      "optometry",
      "gyms and fitness centers",
      "wellness and fitness",
      "pet supplies and vet",
    ],
  ],
  ["educacao", ["education", "school", "university", "kindergarten", "online courses", "books"]],
  ["assinaturas", ["digital services", "video streaming", "music streaming", "gaming", "software"]],
  [
    "compras",
    [
      "shopping",
      "online shopping",
      "clothing",
      "electronics",
      "pet supplies",
      "office supplies",
      "bookstore",
      "sports goods",
      "department stores",
      "kids and toys",
    ],
  ],
  [
    "lazer",
    [
      "leisure",
      "entertainment",
      "cinema, theater and concerts",
      "travel",
      "accommodation",
      "accomodation",
      "airport and airlines",
      "mileage programs",
      "tickets",
      "lottery",
    ],
  ],
  [
    "servicos",
    ["services", "telecommunications", "n/a services", "laundry", "beauty", "barber shop"],
  ],
  [
    "impostos",
    [
      "taxes",
      "income taxes",
      "tax on financial operations",
      "vehicle taxes",
      "property taxes",
      "bank fees",
      "account fees",
      "wire transfer fees and atm fees",
      "credit card fees",
      "legal obligations",
      "late payment and overdraft costs",
      "interests charged",
      "traffic tickets",
      "alimony",
      "fines",
    ],
  ],
  ["seguros", ["insurance", "life insurance", "health insurance"]],
  [
    "emprestimos",
    [
      "loans and financing",
      "loans",
      "financing",
      "real estate financing",
      "vehicle financing",
      "student loan",
    ],
  ],
  ["doacoes", ["donations", "gambling"]],
  // Boleto pago: é um gasto, mas a Pluggy não diz de quê.
  ["outros", ["transfer - bank slip", "bank slip"]],
];

function plain(text: string): string {
  return text.normalize("NFD").replaceAll(/[̀-ͯ]/gu, "").toLowerCase().trim();
}

// Categoria do Prumo para a categoria da Pluggy; desconhecida vira "outros".
export function mapPluggyCategory(pluggyCategory: string | null): CategoryId {
  if (pluggyCategory === null || pluggyCategory.trim() === "") {
    return "outros";
  }
  const name = plain(pluggyCategory);
  for (const [prumo, names] of PLUGGY_TO_PRUMO) {
    if (names.includes(name)) {
      return prumo;
    }
  }
  if (name.startsWith("transfer")) {
    return "transferencias";
  }
  return "outros";
}

export interface CategoryRule {
  readonly matchText: string | null;
  readonly matchCnpj: string | null;
  readonly categoryId: CategoryId;
}

export interface CategoryInput {
  readonly description: string;
  readonly merchantName: string | null;
  readonly merchantCnpj: string | null;
  readonly pluggyCategory: string | null;
}

// Ordem do compilado: regra do usuário, categoria da Pluggy mapeada, "outros".
// A escolha manual de uma transação nunca passa por aqui: a sincronização não a sobrescreve.
export function finalCategory(
  input: CategoryInput,
  rules: ReadonlyArray<CategoryRule>,
): CategoryId {
  const text = plain(`${input.description} ${input.merchantName ?? ""}`);
  for (const rule of rules) {
    if (
      rule.matchCnpj !== null &&
      input.merchantCnpj !== null &&
      rule.matchCnpj === input.merchantCnpj
    ) {
      return rule.categoryId;
    }
    if (
      rule.matchText !== null &&
      rule.matchText.trim() !== "" &&
      text.includes(plain(rule.matchText))
    ) {
      return rule.categoryId;
    }
  }
  return categoryFromDescription(text) ?? mapPluggyCategory(input.pluggyCategory);
}

// O que o nome do lançamento diz melhor que a categoria da Pluggy (que chama tudo de "Shopping"):
// - pagar a fatura (inclusive a entrada de um parcelamento) não é gasto, a compra já contou no cartão;
// - parcela de refinanciamento ou de parcelamento de fatura é dívida, como um empréstimo.
const DESCRIPTION_RULES: ReadonlyArray<readonly [CategoryId, RegExp]> = [
  [
    "impostos",
    /(^|[^a-z])iof([^a-z]|$)|juros (de )?(rotativo|parcelamento|parcelado|financiamento)|juros parcelado|encargos/u,
  ],
  [
    "emprestimos",
    /parcela de refinan|refinanciamento de fatura|parcelamento de fatura|parc(ela)? fat(ura)?( |$)|parc(ela)? (do )?parcelamento/u,
  ],
  [
    "pagamento_fatura",
    /entrada de parcelamento|pagamento (de |da )?fatura|pagto fatura|pag fatura|pagamento cartao|pgto fatura/u,
  ],
];

export function categoryFromDescription(text: string): CategoryId | null {
  const clean = plain(text);
  for (const [id, pattern] of DESCRIPTION_RULES) {
    if (pattern.test(clean)) {
      return id;
    }
  }
  return null;
}
