import { GatewayError, streamResponse, readText } from "@/lib/ai/openai-gateway";
import { z } from "zod";

import type { ReadFacts, ReadLine } from "@/lib/finance/statements";


const DOCUMENTS = ["conta", "fatura", "outro"] as const;
const lineFields = {
  date: z.string(),
  description: z.string(),
  amount: z.number(),
  category: z.string(),
};

// What is copied from an account statement: every movement of the account and the balance left.
const accountSchema = z.object({
  document: z.enum(DOCUMENTS),
  bank: z.string(),
  closingBalance: z.number().nullable(),
  balanceDate: z.string(),
  lines: z.array(z.object({ ...lineFields, direction: z.enum(["saida", "entrada"]) })),
});

// What is copied from a card invoice: each purchase, and the invoice's total, due date and card.
const invoiceSchema = z.object({
  document: z.enum(DOCUMENTS),
  bank: z.string(),
  invoiceTotal: z.number().nullable(),
  dueDate: z.string(),
  cardLimit: z.number().nullable(),
  cardName: z.string(),
  cardLastDigits: z.string(),
  lines: z.array(z.object({ ...lineFields, type: z.enum(["compra", "pagamento", "estorno"]) })),
});

export interface StatementReading {
  // What the document really is, whatever kind the person picked.
  readonly document: (typeof DOCUMENTS)[number];
  readonly bank: string;
  readonly lines: Array<ReadLine>;
  readonly facts: ReadFacts;
}

export interface StatementInput {
  readonly invoice: boolean;
  readonly today: string;
  readonly text: string;
  // A PDF or image as a data URL, or null when the file was sent as text.
  readonly fileData: string | null;
  readonly fileName: string;
  readonly categories: ReadonlyArray<string>;
  readonly maximumLines: number;
}

const NO_READ_FACTS: ReadFacts = {
  closingBalance: null,
  balanceDate: "",
  invoiceTotal: null,
  dueDate: "",
  cardLimit: null,
  cardName: "",
  cardLastDigits: "",
};

function parseAccount(text: string): StatementReading | null {
  const parsed = accountSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    return null;
  }
  const { document, bank, lines, closingBalance, balanceDate } = parsed.data;
  return { document, bank, lines, facts: { ...NO_READ_FACTS, closingBalance, balanceDate } };
}

function parseInvoice(text: string): StatementReading | null {
  const parsed = invoiceSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    return null;
  }
  const { document, bank, lines, ...facts } = parsed.data;
  return {
    document,
    bank,
    // Only purchases are spending; payments of the invoice and refunds are not.
    lines: lines.map((line) => ({
      date: line.date,
      description: line.description,
      amount: line.amount,
      category: line.category,
      direction: line.type === "compra" ? "saida" : "entrada",
    })),
    facts: { ...NO_READ_FACTS, ...facts },
  };
}

// Copies what a file prints, with one reader for each kind of file: the account statement gives
// what came in, what went out and the balance; the card invoice gives the purchases, the total,
// the due date and the card. It only reads; no amount is calculated.
export async function readStatement(input: StatementInput): Promise<StatementReading | null> {
  const text = await readStatementText(input);
  try {
    return input.invoice ? parseInvoice(text) : parseAccount(text);
  } catch {
    return null;
  }
}

function statementFile(input: StatementInput) {
  if (input.fileData === null) {
    return [];
  }
  if (input.fileData.startsWith("data:image/")) {
    return [{ type: "input_image" as const, image_url: input.fileData, detail: "high" as const }];
  }
  return [{ type: "input_file" as const, file_data: input.fileData, filename: input.fileName }];
}

const SHARED_RULES = [
  'Em "document", diga o que o arquivo realmente é: "conta" para extrato de conta-corrente, poupança ou conta de pagamento (movimentações com saldo); "fatura" para fatura de cartão de crédito (compras, total a pagar, vencimento); "outro" para qualquer outra coisa. Se o arquivo não for do tipo que você lê aqui, devolva a lista de lançamentos vazia.',
  "Um número que o documento não mostra fica nulo e um texto que não aparece fica vazio; nunca calcule nem estime esses campos.",
  "Nunca invente um lançamento ou um valor.",
  'Em "bank", escreva o nome do banco que emitiu o documento, ou texto vazio se não aparecer.',
];

function accountInstructions(input: StatementInput): Array<string> {
  return [
    "Você lê um extrato de conta-corrente de um banco brasileiro. O extrato mostra todo o dinheiro que entrou e saiu da conta e o saldo que ficou nela.",
    `Hoje é ${input.today}. Copie cada movimentação com a data em AAAA-MM-DD, a descrição como aparece e o valor em reais sempre positivo.`,
    'Em "direction": "entrada" para dinheiro que entrou na conta (salário, Pix e transferências recebidos, depósitos, rendimentos, resgates, estornos e créditos); "saida" para dinheiro que saiu da conta (Pix e transferências enviados, compras no débito, boletos e contas pagos, saques, tarifas, juros, aplicações e o pagamento da fatura do cartão). Use o sinal, a coluna de débito/crédito ou as letras D e C do documento para decidir.',
    `Copie todas as movimentações, até o máximo de ${String(input.maximumLines)}, começando pelas mais recentes. Linhas de saldo (saldo anterior, saldo do dia, saldo final), totais e resumos não são movimentações.`,
    `Escolha a categoria somente desta lista: ${input.categories.join(", ")}. O pagamento da fatura do cartão de crédito recebe "Pagamento de fatura"; o salário ou pagamento recebido de empregador recebe "Salário".`,
    'Em "closingBalance", copie o saldo final da conta: o saldo mais recente que o documento mostra, negativo se a conta estiver negativa. Em "balanceDate", a data desse saldo em AAAA-MM-DD.',
    ...SHARED_RULES,
  ];
}

function invoiceInstructions(input: StatementInput): Array<string> {
  const categories = input.categories.filter(
    (category) => category !== "Pagamento de fatura" && category !== "Salário",
  );
  return [
    "Você lê uma fatura de cartão de crédito de um banco brasileiro. A fatura mostra o que a pessoa gastou no cartão: cada compra, o total a pagar, o vencimento e o limite.",
    `Hoje é ${input.today}. Copie cada lançamento desta fatura com a data da compra em AAAA-MM-DD, a descrição como aparece (mantenha a parcela, como "3/10") e o valor em reais sempre positivo. Em compra parcelada, o valor é o da parcela cobrada nesta fatura, não o total da compra.`,
    'Em "type": "compra" para compras, parcelas, anuidade, juros, IOF e outros encargos cobrados nesta fatura; "pagamento" para o pagamento de fatura anterior; "estorno" para estornos, devoluções e créditos.',
    `Copie todos os lançamentos, até o máximo de ${String(input.maximumLines)}, começando pelos mais recentes. Saldo da fatura anterior, totais, resumos, parcelas de faturas futuras e simulações de parcelamento não são lançamentos.`,
    `Escolha a categoria somente desta lista: ${categories.join(", ")}. Anuidade, juros, IOF e encargos recebem "Tarifas".`,
    'Em "invoiceTotal", copie o total a pagar desta fatura; em "dueDate", o vencimento em AAAA-MM-DD; em "cardLimit", o limite total do cartão; em "cardName", o nome do cartão; em "cardLastDigits", os 4 últimos dígitos do cartão.',
    ...SHARED_RULES,
  ];
}

const LINE_PROPERTIES = {
  date: { type: "string" },
  description: { type: "string" },
  amount: { type: "number" },
  category: { type: "string" },
};

function strictObject<Properties extends object>(properties: Properties) {
  return {
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

function statementFormat(invoice: boolean) {
  const shared = { document: { type: "string", enum: [...DOCUMENTS] }, bank: { type: "string" } };
  if (invoice) {
    return strictObject({
      ...shared,
      invoiceTotal: { type: ["number", "null"] },
      dueDate: { type: "string" },
      cardLimit: { type: ["number", "null"] },
      cardName: { type: "string" },
      cardLastDigits: { type: "string" },
      lines: {
        type: "array",
        items: strictObject({
          ...LINE_PROPERTIES,
          type: { type: "string", enum: ["compra", "pagamento", "estorno"] },
        }),
      },
    });
  }
  return strictObject({
    ...shared,
    closingBalance: { type: ["number", "null"] },
    balanceDate: { type: "string" },
    lines: {
      type: "array",
      items: strictObject({
        ...LINE_PROPERTIES,
        direction: { type: "string", enum: ["saida", "entrada"] },
      }),
    },
  });
}

async function readStatementText(input: StatementInput): Promise<string> {
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions: (input.invoice ? invoiceInstructions(input) : accountInstructions(input)).join(
      " ",
    ),
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text: `Arquivo: ${input.fileName}\n${input.text === "" ? "Leia o documento anexado." : input.text}`,
          },
          ...statementFile(input),
        ],
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: input.invoice ? "fatura" : "extrato",
        strict: true,
        schema: statementFormat(input.invoice),
      },
    },
  });
  return readText(stream);
}

const requestSchema = z.object({
  verb: z.enum(["anotar", "perguntar", "explicar", "criar", "lembrar", "corrigir", "outro"]),
  amount: z.number().nullable(),
  category: z.string(),
  merchant: z.string(),
  day: z.string(),
  name: z.string(),
});
export type RequestReading = z.infer<typeof requestSchema>;

export interface RequestInput {
  readonly text: string;
  readonly today: string;
  readonly categories: ReadonlyArray<string>;
  readonly merchants: ReadonlyArray<string>;
}

// Understands what the person asked for. It only labels the sentence; every number shown later
// is calculated by the app.
export async function interpretRequest(input: RequestInput): Promise<RequestReading | null> {
  const stream = await streamResponse({
    model: "openai/gpt-6.1-sol",
    instructions: [
      "Você classifica um pedido feito ao assistente do Prumo, um aplicativo brasileiro de finanças pessoais. Não responda ao pedido: apenas preencha os campos.",
      'verb: "anotar" (registrar um gasto já feito), "perguntar" (se um gasto cabe ou quanto pode gastar), "explicar" (por que um gasto mudou), "criar" (criar uma meta de guardar dinheiro), "lembrar" (guardar um lembrete), "corrigir" (mudar a categoria de uma loja) ou "outro".',
      "amount: o valor em reais citado no pedido, ou null. Nunca invente um valor.",
      `category: uma categoria desta lista, ou texto vazio: ${input.categories.join(", ")}.`,
      `merchant: o nome da loja citada; em "corrigir", copie o nome exatamente como nesta lista quando houver correspondência: ${input.merchants.join(", ")}. Texto vazio se não houver.`,
      `day: a data citada, em AAAA-MM-DD, calculada a partir de hoje (${input.today}); para um mês sem dia, use o dia 01. Texto vazio se não houver.`,
      'name: em "criar", o nome curto da meta; em "lembrar", o que lembrar, em poucas palavras. Texto vazio nos outros casos.',
    ].join(" "),
    input: input.text,
    text: {
      format: {
        type: "json_schema",
        name: "pedido",
        strict: true,
        schema: {
          type: "object",
          properties: {
            verb: {
              type: "string",
              enum: ["anotar", "perguntar", "explicar", "criar", "lembrar", "corrigir", "outro"],
            },
            amount: { type: ["number", "null"] },
            category: { type: "string" },
            merchant: { type: "string" },
            day: { type: "string" },
            name: { type: "string" },
          },
          required: ["verb", "amount", "category", "merchant", "day", "name"],
          additionalProperties: false,
        },
      },
    },
  });
  try {
    const parsed = requestSchema.safeParse(JSON.parse(await readText(stream)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Runs a model call and gives null when the AI service could not answer.
export async function orNull<Result>(call: () => Promise<Result>): Promise<Result | null> {
  try {
    return await call();
  } catch (error) {
    if (error instanceof GatewayError) {
      return null;
    }
    throw error;
  }
}
