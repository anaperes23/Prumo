import { describe, expect, it } from "vitest";

import { activityKind, matchesFilter, matchesSearch, signedCents } from "@/lib/core/activity";
import type { ActivityInput } from "@/lib/core/activity";
import { answerDoubt, findCents, guessCategory, readIntent, reminderDay } from "@/lib/core/agent";
import { categoryName } from "@/lib/core/categories";
import type { FlowTransaction } from "@/lib/core/flows";
import { inflowKind, monthFlow, outflowKind } from "@/lib/core/flows";
import { groupByClass, investmentClass } from "@/lib/core/investments";
import { bandPath, layoutSankey } from "@/lib/core/sankey";

function tx(partial: Partial<FlowTransaction>): FlowTransaction {
  return {
    accountType: "CREDIT",
    amountCents: 1000,
    categoryId: "mercado",
    pluggyCategory: null,
    description: "Compra",
    paymentMethod: null,
    installmentNumber: null,
    isInternalTransfer: false,
    isCardPayment: false,
    isManual: false,
    status: "POSTED",
    ...partial,
  };
}

describe("entradas e saídas do mês", () => {
  it("separa os tipos de saída", () => {
    expect(outflowKind(tx({}))).toBe("mes");
    expect(outflowKind(tx({ installmentNumber: 3 }))).toBe("parcelas");
    expect(outflowKind(tx({ installmentNumber: 1 }))).toBe("mes");
    expect(
      outflowKind(tx({ categoryId: "emprestimos", accountType: "BANK", amountCents: -500 })),
    ).toBe("emprestimos");
    expect(
      outflowKind(tx({ description: "IOF compra internacional", categoryId: "impostos" })),
    ).toBe("encargos");
    expect(outflowKind(tx({ pluggyCategory: "Bank fees", categoryId: "impostos" }))).toBe(
      "encargos",
    );
    expect(
      outflowKind(tx({ categoryId: "investimentos", accountType: "BANK", amountCents: -100_000 })),
    ).toBe("aportes");
  });

  it("deixa de fora fatura, transferência entre contas e entradas", () => {
    expect(outflowKind(tx({ isCardPayment: true }))).toBeNull();
    expect(
      outflowKind(tx({ accountType: "BANK", amountCents: -100, isInternalTransfer: true })),
    ).toBeNull();
    expect(outflowKind(tx({ accountType: "BANK", amountCents: 100 }))).toBeNull();
    expect(outflowKind(tx({ status: "PENDING" }))).toBeNull();
  });

  it("classifica as entradas", () => {
    const bank = { accountType: "BANK", categoryId: "receitas" };
    expect(inflowKind(tx({ ...bank, amountCents: 780_000, pluggyCategory: "Salary" }))).toBe(
      "salario",
    );
    expect(
      inflowKind(
        tx({ ...bank, amountCents: 35_000, paymentMethod: "PIX", categoryId: "transferencias" }),
      ),
    ).toBe("pix");
    expect(inflowKind(tx({ ...bank, amountCents: 12_000, description: "Estorno compra" }))).toBe(
      "reembolsos",
    );
    expect(inflowKind(tx({ ...bank, amountCents: 342, pluggyCategory: "Interests" }))).toBe(
      "rendimentos",
    );
    expect(inflowKind(tx({ ...bank, amountCents: 100, isInternalTransfer: true }))).toBeNull();
    expect(inflowKind(tx({ amountCents: 100 }))).toBeNull();
  });

  it("soma o mês e o que sobrou", () => {
    const flow = monthFlow(
      [
        tx({
          accountType: "BANK",
          amountCents: 800_000,
          pluggyCategory: "Salary",
          categoryId: "receitas",
        }),
        tx({ amountCents: 20_000, categoryId: "mercado" }),
        tx({ amountCents: 5000, categoryId: "alimentacao" }),
        tx({ amountCents: 10_000, installmentNumber: 2 }),
        tx({ accountType: "BANK", amountCents: -100_000, categoryId: "investimentos" }),
        tx({ accountType: null, isManual: true, amountCents: -4500, categoryId: "mercado" }),
      ],
      categoryName,
    );
    expect(flow.inCents).toBe(800_000);
    expect(flow.outCents).toBe(20_000 + 5000 + 10_000 + 100_000 + 4500);
    expect(flow.leftCents).toBe(800_000 - 139_500);
    expect(flow.categories.map((part) => [part.id, part.cents])).toEqual([
      ["mercado", 24_500],
      ["alimentacao", 5000],
    ]);
  });
});

describe("investimentos por classe", () => {
  it("usa tipo e subtipo da Pluggy", () => {
    expect(investmentClass("FIXED_INCOME", "TREASURY")).toBe("tesouro");
    expect(investmentClass("FIXED_INCOME", "CDB")).toBe("renda_fixa");
    expect(investmentClass("MUTUAL_FUND", null)).toBe("fundos");
    expect(investmentClass("EQUITY", "STOCK")).toBe("renda_variavel");
    expect(investmentClass("SECURITY", "PGBL")).toBe("previdencia");
    expect(investmentClass(null, null)).toBe("outros");
  });

  it("agrupa na ordem do design com a participação", () => {
    const groups = groupByClass([
      { type: "EQUITY", subtype: null, gross_cents: 100 },
      { type: "FIXED_INCOME", subtype: "CDB", gross_cents: 300 },
    ]);
    expect(groups.map((group) => [group.id, group.cents, group.share])).toEqual([
      ["renda_fixa", 300, 0.75],
      ["renda_variavel", 100, 0.25],
    ]);
  });
});

describe("atividades", () => {
  const base: ActivityInput = {
    accountType: "BANK",
    amountCents: -4500,
    categoryId: "mercado",
    isCardPayment: false,
    description: "SUPERMERCADO PAO DE MEL",
    merchantName: null,
    bankName: "Nubank",
  };

  it("acha o tipo e o sinal", () => {
    expect(activityKind(base)).toBe("saida");
    expect(activityKind({ ...base, amountCents: 35_000 })).toBe("entrada");
    expect(activityKind({ ...base, accountType: "CREDIT", amountCents: 4500 })).toBe("saida");
    expect(signedCents({ ...base, accountType: "CREDIT", amountCents: 4500 })).toBe(-4500);
    expect(activityKind({ ...base, isCardPayment: true })).toBe("pagamento");
    expect(activityKind({ ...base, categoryId: "investimentos" })).toBe("investimento");
  });

  it("busca por nome, banco, categoria e valor", () => {
    expect(matchesSearch(base, "pão de mel")).toBe(true);
    expect(matchesSearch(base, "nubank")).toBe(true);
    expect(matchesSearch(base, "Mercado")).toBe(true);
    expect(matchesSearch(base, "45,00")).toBe(true);
    expect(matchesSearch(base, "itau")).toBe(false);
    expect(matchesFilter(base, "entrada")).toBe(false);
    expect(matchesFilter(base, "todas")).toBe(true);
  });
});

describe("conversa com o agente", () => {
  it("anota um gasto com valor e categoria", () => {
    expect(readIntent("Gastei 45 no mercado", null, "2026-12-10")).toEqual({
      kind: "anotar",
      cents: 4500,
      description: "mercado",
      categoryId: "mercado",
    });
    expect(findCents("paguei R$ 1.200,50 de aluguel")).toBe(120_050);
    expect(guessCategory("uber pra casa")).toBe("transporte");
  });

  it("entende lembrete com dia", () => {
    expect(reminderDay("me lembra do aluguel dia 15", "2026-12-10")).toBe("2026-12-15");
    expect(reminderDay("todo dia 5", "2026-12-10")).toBe("2027-01-05");
    expect(reminderDay("amanhã", "2026-12-31")).toBe("2027-01-01");
    const intent = readIntent("Me lembra do aluguel todo dia 10", null, "2026-12-10");
    expect(intent).toEqual({ kind: "lembrete", text: "aluguel todo dia 10", day: "2026-12-10" });
  });

  it("acha a compra e a categoria para recategorizar", () => {
    expect(readIntent("Muda a compra da Amazon para Compras", null, "2026-12-10")).toEqual({
      kind: "categorizar",
      query: "amazon",
      categoryId: "compras",
    });
  });

  it("responde se cabe um gasto", () => {
    const numbers = {
      monthSpentCents: 0,
      topCategory: null,
      balanceCents: 100_000,
      openBillsCents: 40_000,
      nextDue: null,
      investedCents: 0,
      daysLeftInMonth: 10,
    };
    const intent = readIntent("Posso gastar 300 no sábado?", null, "2026-12-10");
    expect(intent).toEqual({ kind: "duvida", topic: "posso_gastar", cents: 30_000 });
    expect(answerDoubt("posso_gastar", 30_000, numbers)).toContain("Cabe");
    expect(answerDoubt("posso_gastar", 90_000, numbers)).toContain("não cabe");
  });
});

describe("fluxo de caixa (Sankey)", () => {
  it("divide a barra de origem entre as ligações", () => {
    const layout = layoutSankey(
      [
        [{ id: "in", name: "Entradas", cents: 100, color: "a" }],
        [
          { id: "x", name: "X", cents: 60, color: "b" },
          { id: "y", name: "Y", cents: 40, color: "c" },
        ],
      ],
      [
        { from: "in", to: "x", cents: 60 },
        { from: "in", to: "y", cents: 40 },
      ],
      {
        columnX: [0, 100],
        barWidth: 10,
        pxPerCent: 1,
        gap: 10,
        minHeight: 2,
        top: 0,
        labelWidth: 50,
      },
    );
    expect(layout.nodes.find((node) => node.id === "y")?.y).toBe(70);
    expect(layout.links[1]?.path).toBe(bandPath(10, 60, 40, 100, 70, 40));
    expect(layout.width).toBe(160);
  });
});
