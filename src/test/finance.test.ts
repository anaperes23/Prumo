import { describe, expect, it } from "vitest";

import {
  cardSummary,
  compareWithUsual,
  spendingBySource,
  spendingLevel,
  spentInMonth,
} from "@/lib/finance/analysis";
import type { UploadFacts } from "@/lib/finance/banks";
import { connectedBanks } from "@/lib/finance/banks";
import type { Position } from "@/lib/finance/investments";
import { positionResult, splitByResult, summarizePortfolio } from "@/lib/finance/investments";
import { liveFinance } from "@/lib/finance/live";
import {
  cleanFacts,
  cleanLines,
  detectedKind,
  markRecurring,
  matchBank,
  sortEntries,
  summarizeStatement,
  toTransactions,
  withoutPaidInvoices,
} from "@/lib/finance/statements";
import type { Transaction } from "@/lib/finance/transactions";

function upload(facts: Partial<UploadFacts> & Pick<UploadFacts, "id" | "kind">): UploadFacts {
  return {
    bank_code: "nubank",
    created_at: "2026-12-05T10:00:00Z",
    closing_balance: null,
    balance_date: null,
    invoice_total: null,
    due_date: null,
    card_limit: null,
    card_name: null,
    card_last_digits: null,
    ...facts,
  };
}

const POSITIONS: ReadonlyArray<Position> = [
  {
    id: "cdb",
    bankCode: "inter",
    name: "CDB",
    detail: "",
    kind: "Renda fixa",
    invested: 1000,
    current: 1100,
    monthPercent: 1,
  },
  {
    id: "acao",
    bankCode: "inter",
    name: "Ação",
    detail: "",
    kind: "Ações",
    invested: 2000,
    current: 1538.4,
    monthPercent: -2,
  },
  {
    id: "fii",
    bankCode: "inter",
    name: "Fundo",
    detail: "",
    kind: "Fundos imobiliários",
    invested: 500,
    current: 450,
    monthPercent: -1,
  },
];

function purchase(date: string, amount: number, method: Transaction["method"]): Transaction {
  return {
    id: `${date}-${String(amount)}`,
    bankCode: "nubank",
    date,
    time: "12:00",
    merchant: "Loja",
    description: "Compra",
    category: "Teste",
    amount,
    kind: "gasto",
    method,
    source: method === "Crédito" ? "fatura" : "conta",
    installments: 1,
    recurring: false,
  };
}

describe("ritmo de gastos do mês", () => {
  it("avisa que gastou muito quando passa de 10% acima da média", () => {
    expect(spendingLevel(1111, 1000)).toBe("acima");
  });

  it("avisa que gastou pouco quando fica mais de 10% abaixo da média", () => {
    expect(spendingLevel(889, 1000)).toBe("abaixo");
  });

  it("considera dentro da média até 10% para cima ou para baixo", () => {
    expect(spendingLevel(1100, 1000)).toBe("dentro");
    expect(spendingLevel(900, 1000)).toBe("dentro");
  });

  it("compara o mês até hoje com o mesmo trecho dos três meses anteriores", () => {
    const entries = [
      purchase("2026-12-03", 300, "Pix"),
      purchase("2026-11-02", 100, "Pix"),
      purchase("2026-11-20", 900, "Pix"),
      purchase("2026-10-04", 100, "Pix"),
      purchase("2026-09-01", 100, "Pix"),
    ];

    const comparison = compareWithUsual(entries, new Date(2026, 11, 5));

    expect(comparison.current).toBe(300);
    expect(comparison.average).toBe(100);
    expect(comparison.level).toBe("acima");
  });

  it("soma só os gastos do mês pedido, sem contar entradas", () => {
    const salary: Transaction = { ...purchase("2026-12-05", 5000, "Pix"), kind: "entrada" };
    const entries = [
      purchase("2026-12-01", 10.1, "Pix"),
      purchase("2026-12-02", 20.2, "Pix"),
      salary,
    ];

    expect(spentInMonth(entries, "2026-12")).toBe(30.3);
  });
});

describe("bancos e cartões vêm só dos arquivos enviados", () => {
  it("sem arquivo enviado não há banco, saldo nem cartão", () => {
    expect(connectedBanks([])).toEqual([]);
  });

  it("o saldo é o do extrato mais recente que mostra saldo; a fatura não cria conta", () => {
    const banks = connectedBanks([
      upload({ id: "a", kind: "conta", closing_balance: 900, balance_date: "2026-10-31" }),
      upload({ id: "b", kind: "conta", closing_balance: 1234.56, balance_date: "2026-11-30" }),
      upload({ id: "c", kind: "conta" }),
      upload({ id: "d", kind: "fatura", bank_code: "itau", invoice_total: 300 }),
    ]);

    expect(banks.map((bank) => bank.code)).toEqual(["nubank", "itau"]);
    expect(banks[0]).toMatchObject({ balance: 1234.56, balanceDate: "2026-11-30", card: null });
    expect(banks[1]).toMatchObject({ balance: 0, hasAccount: false });
    expect(banks[1]?.card).toMatchObject({ uploadId: "d", invoiceTotal: 300 });
  });

  it("a fatura mostra o total, o vencimento e o limite lidos do arquivo", () => {
    const [bank] = connectedBanks([
      upload({
        id: "f",
        kind: "fatura",
        invoice_total: 250,
        due_date: "2026-12-10",
        card_limit: 1000,
        card_last_digits: "4821",
      }),
    ]);
    if (bank?.card === null || bank === undefined) {
      throw new Error("sem cartão");
    }
    const entries = [
      { ...purchase("2026-11-20", 200, "Crédito"), uploadId: "f" },
      { ...purchase("2026-11-21", 40, "Crédito"), uploadId: "outra" },
    ];

    const summary = cardSummary(bank, bank.card, entries, new Date(2026, 11, 5));

    expect(summary.invoice).toBe(250);
    expect(summary.purchases).toHaveLength(1);
    expect(summary.available).toBe(750);
    expect(summary.usedPercent).toBe(25);
    expect(summary.daysToDue).toBe(5);
    expect(summary.open).toBe(true);
  });

  it("sem total no arquivo, a fatura é a soma das compras; sem limite, não há limite", () => {
    const [bank] = connectedBanks([upload({ id: "f", kind: "fatura", due_date: "2026-12-01" })]);
    if (bank?.card === null || bank === undefined) {
      throw new Error("sem cartão");
    }
    const entries = [{ ...purchase("2026-11-20", 200, "Crédito"), uploadId: "f" }];

    const summary = cardSummary(bank, bank.card, entries, new Date(2026, 11, 5));

    expect(summary.invoice).toBe(200);
    expect(summary.available).toBeNull();
    expect(summary.open).toBe(false);
  });
});

describe("contas da Pluggy", () => {
  it("separa poupança, corrente e cartão e não soma a fatura no saldo", () => {
    const live = liveFinance(
      [
        {
          id: "poupanca",
          type: "BANK",
          subtype: "SAVINGS_ACCOUNT",
          name: "Sib Bank",
          number: null,
          balance_cents: 4_123_307,
          credit_limit_cents: null,
          due_date: null,
        },
        {
          id: "corrente",
          type: "BANK",
          subtype: "CHECKING_ACCOUNT",
          name: "Sib Bank",
          number: null,
          balance_cents: 10_000_000_004,
          credit_limit_cents: null,
          due_date: null,
        },
        {
          id: "cartao",
          type: "CREDIT",
          subtype: "CREDIT_CARD",
          name: "Dinners Grafite",
          number: "4321",
          balance_cents: 692_026,
          credit_limit_cents: 1_000_000,
          due_date: "2026-11-01",
        },
      ],
      [
        {
          id: "entrada",
          account_id: "corrente",
          date: "2026-12-01",
          description: "Pix recebido",
          amount_cents: 10_000,
          type: "CREDIT",
          category: null,
        },
        {
          id: "compra",
          account_id: "cartao",
          date: "2026-12-02",
          description: "Mercado",
          amount_cents: 5_000,
          type: "DEBIT",
          category: "Groceries",
        },
      ],
      new Date(2026, 11, 9),
    );

    expect(live.banks.map((bank) => bank.name)).toEqual([
      "Sib Bank · Poupança",
      "Sib Bank · Conta corrente",
    ]);
    expect(live.banks[0]?.balance).toBeCloseTo(41233.07, 2);
    expect(live.banks[1]?.balance).toBeCloseTo(100_000_000.04, 2);
    expect(live.cards).toHaveLength(1);
    expect(live.cards[0]?.invoice).toBeCloseTo(6920.26, 2);
    expect(live.cards[0]?.card.name).toBe("Dinners Grafite");
    expect(live.cards[0]?.open).toBe(false);
    expect(live.entries.find((entry) => entry.id === "entrada")?.kind).toBe("entrada");
    expect(live.entries.find((entry) => entry.id === "compra")?.source).toBe("fatura");
  });
});

describe("investimentos", () => {
  it("separa ganhos e perdas da carteira", () => {
    const summary = summarizePortfolio(POSITIONS);

    expect(summary.gains).toBeCloseTo(100, 2);
    expect(summary.losses).toBeCloseTo(-511.6, 2);
    expect(summary.result).toBeCloseTo(-411.6, 2);
  });
});

describe("carteira em melhores e piores", () => {
  it("separa quem rende de quem perde, do maior para o menor", () => {
    const positions = POSITIONS;
    const sides = splitByResult(positions);

    expect(sides.best.length + sides.worst.length).toBe(positions.length);
    expect(sides.best.every((position) => positionResult(position) >= 0)).toBe(true);
    expect(sides.worst.every((position) => positionResult(position) < 0)).toBe(true);
    const gains = sides.best.map((position) => positionResult(position));
    expect(gains).toEqual(gains.toSorted((first, second) => second - first));
    const losses = sides.worst.map((position) => positionResult(position));
    expect(losses).toEqual(losses.toSorted((first, second) => first - second));
  });
});

describe("extrato enviado", () => {
  const read = [
    {
      date: "2026-12-01",
      description: " Pix Maria ",
      amount: 150,
      direction: "entrada",
      category: "Salário",
    },
    {
      date: "2026-12-03",
      description: "Mercado Azul",
      amount: -82.456,
      direction: "saida",
      category: "Mercado",
    },
    {
      date: "2026-12-09",
      description: "Futuro",
      amount: 10,
      direction: "saida",
      category: "Lazer",
    },
    {
      date: "03/12/2026",
      description: "Data errada",
      amount: 10,
      direction: "saida",
      category: "Lazer",
    },
    {
      date: "2026-12-02",
      description: "Sem valor",
      amount: 0,
      direction: "saida",
      category: "Lazer",
    },
    {
      date: "2026-12-02",
      description: "Loja",
      amount: 20,
      direction: "saida",
      category: "Inventada",
    },
  ] as const;

  it("da conta-corrente entram saídas e entradas válidas, até hoje", () => {
    const lines = cleanLines(read, "conta", "2026-12-05");

    expect(lines.map((line) => line.description)).toEqual(["Mercado Azul", "Loja", "Pix Maria"]);
    expect(lines.at(0)).toMatchObject({ amount: 82.46, kind: "gasto", method: "Débito" });
    expect(lines.at(1)?.category).toBe("Outros");
    expect(lines.at(2)).toMatchObject({ kind: "entrada", method: "Pix" });
    expect(summarizeStatement(lines)).toMatchObject({ count: 3, spent: 102.46, received: 150 });
  });

  it("da fatura só entram compras, sempre no crédito", () => {
    const lines = cleanLines(read, "fatura", "2026-12-05");

    expect(lines.map((line) => line.description)).toEqual(["Mercado Azul", "Loja"]);
    expect(lines.every((line) => line.method === "Crédito" && line.kind === "gasto")).toBe(true);
  });

  it("reconhece o banco pelo nome", () => {
    expect(matchBank("Itaú Unibanco S.A.")).toBe("itau");
    expect(matchBank("extrato_nubank_dez.pdf")).toBe("nubank");
    expect(matchBank("Banco do Brasil")).toBe("bb");
    expect(matchBank("Conta de internet")).toBeNull();
  });

  it("reconhece o banco pelo nome", () => {
    expect(matchBank("Itaú Unibanco S.A.")).toBe("itau");
    expect(matchBank("extrato_nubank_dez.pdf")).toBe("nubank");
    expect(matchBank("Banco do Brasil")).toBe("bb");
    expect(matchBank("Caixa Econômica Federal")).toBe("caixa");
    expect(matchBank("Conta de internet")).toBeNull();
  });

  it("os lançamentos enviados viram a conta, do mais novo ao mais antigo, até hoje", () => {
    const rows = toTransactions([
      {
        id: "a",
        upload_id: "u1",
        bank_code: "nubank",
        entry_date: "2026-12-04",
        description: "Mercado Azul",
        merchant: "Mercado Azul",
        category: "Mercado",
        amount: 82.46,
        kind: "gasto",
        method: "Crédito",
      },
      {
        id: "b",
        upload_id: "u1",
        bank_code: "nubank",
        entry_date: "2026-12-09",
        description: "Agendado",
        merchant: "Agendado",
        category: "Outros",
        amount: 10,
        kind: "gasto",
        method: "Débito",
      },
    ]);

    const entries = sortEntries([purchase("2026-12-01", 5, "Pix"), ...rows], "2026-12-05");

    expect(entries.map((entry) => entry.id)).toEqual(["extrato|a", "2026-12-01-5"]);
    expect(entries[0]?.uploadId).toBe("u1");
  });

  it("do extrato da conta fica o saldo; da fatura, total, vencimento e cartão", () => {
    const facts = {
      closingBalance: 1234.567,
      balanceDate: "2026-11-30",
      invoiceTotal: 980.4,
      dueDate: "2026-12-10",
      cardLimit: 5000,
      cardName: " Nubank Gold ",
      cardLastDigits: "4821",
    };

    expect(cleanFacts(facts, "conta", "2026-12-05")).toMatchObject({
      closingBalance: 1234.57,
      balanceDate: "2026-11-30",
      invoiceTotal: null,
      cardLimit: null,
    });
    expect(cleanFacts(facts, "fatura", "2026-12-05")).toMatchObject({
      closingBalance: null,
      invoiceTotal: 980.4,
      dueDate: "2026-12-10",
      cardLimit: 5000,
      cardName: "Nubank Gold",
      cardLastDigits: "4821",
    });
  });

  it("o que o arquivo não mostra fica vazio, nunca zero ou inventado", () => {
    const facts = {
      closingBalance: null,
      balanceDate: "30/11",
      invoiceTotal: 0,
      dueDate: "",
      cardLimit: null,
      cardName: "",
      cardLastDigits: "12",
    };

    expect(cleanFacts(facts, "conta", "2026-12-05").closingBalance).toBeNull();
    expect(cleanFacts(facts, "fatura", "2026-12-05")).toMatchObject({
      invoiceTotal: null,
      dueDate: null,
      cardName: null,
      cardLastDigits: null,
    });
  });

  it("os gastos somam o que saiu da conta-corrente e as compras da fatura, cada um na sua parte", () => {
    const kinds = new Map([
      ["conta-1", "conta"],
      ["fatura-1", "fatura"],
    ]);
    const row = {
      bank_code: "nubank",
      entry_date: "2026-12-02",
      merchant: "Loja",
      category: "Outros",
      method: "Débito",
    };
    const entries = toTransactions(
      [
        {
          ...row,
          id: "a",
          upload_id: "conta-1",
          description: "Pix enviado",
          amount: 100,
          kind: "gasto",
        },
        {
          ...row,
          id: "b",
          upload_id: "conta-1",
          description: "Salário",
          amount: 3000,
          kind: "entrada",
        },
        {
          ...row,
          id: "c",
          upload_id: "fatura-1",
          description: "Mercado",
          amount: 250.5,
          kind: "gasto",
        },
        {
          ...row,
          id: "d",
          upload_id: "fatura-1",
          description: "Loja 2/3",
          amount: 49.5,
          kind: "gasto",
        },
      ],
      kinds,
    );

    expect(entries.map((entry) => entry.source)).toEqual(["conta", "conta", "fatura", "fatura"]);
    expect(
      entries
        .filter((entry) => entry.source === "fatura")
        .every((entry) => entry.method === "Crédito"),
    ).toBe(true);
    expect(spendingBySource(entries, "2026-12")).toEqual({ account: 100, card: 300, noted: 0 });
    expect(spentInMonth(entries, "2026-12")).toBe(400);
  });

  it("no extrato da conta, o pagamento do cartão é reconhecido pela descrição", () => {
    const line = {
      date: "2026-12-01",
      amount: 5206.18,
      direction: "saida",
      category: "Outros",
    } as const;
    const lines = cleanLines(
      [
        { ...line, description: "GASTOS CARTAO DE CREDITO" },
        { ...line, description: "Pagamento de Fatura" },
        { ...line, description: "Pix enviado Maria" },
      ],
      "conta",
      "2026-12-05",
    );

    expect(lines.map((item) => item.category)).toEqual([
      "Pagamento de fatura",
      "Pagamento de fatura",
      "Outros",
    ]);
    expect(
      cleanLines(
        [{ ...line, description: "Loja", category: "Pagamento de fatura" }],
        "fatura",
        "2026-12-05",
      )[0]?.category,
    ).toBe("Outros");
  });

  it("um arquivo do outro tipo é lido como o que ele é", () => {
    expect(detectedKind("conta", "fatura")).toBe("fatura");
    expect(detectedKind("fatura", "conta")).toBe("conta");
    expect(detectedKind("conta", "outro")).toBe("conta");
  });

  it("com a fatura enviada, o pagamento dela na conta não conta como gasto de novo", () => {
    const payment = { ...purchase("2026-12-03", 900, "Débito"), category: "Pagamento de fatura" };
    const entries = [payment, purchase("2026-12-02", 50, "Crédito")];

    expect(withoutPaidInvoices(entries, true)).toHaveLength(1);
    expect(withoutPaidInvoices(entries, false)).toHaveLength(2);
  });

  it("contas da casa, assinaturas e salário repetem todo mês; compras do dia a dia não", () => {
    const rent = { ...purchase("2026-11-05", 1500, "Pix"), category: "Moradia" };
    const market = { ...purchase("2026-11-06", 200, "Débito"), category: "Mercado" };
    const salary: Transaction = {
      ...purchase("2026-11-05", 4000, "Pix"),
      kind: "entrada",
      category: "Salário",
    };
    const gift: Transaction = { ...purchase("2026-11-07", 100, "Pix"), kind: "entrada" };

    expect(markRecurring([rent, market, salary, gift]).map((entry) => entry.recurring)).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });
});
