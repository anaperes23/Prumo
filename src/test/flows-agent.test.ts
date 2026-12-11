import { describe, expect, it } from "vitest";

import { findAmountCents, findWhen, guessCategory, interpret } from "@/lib/core/agent";
import type { FlowTransaction } from "@/lib/core/flows";
import { inflowGroup, outflowGroup, summarizeFlows } from "@/lib/core/flows";
import { bankFromText, bankOfAccount } from "@/lib/core/banks";
import type { CategoryInput } from "@/lib/core/categories";
import { finalCategory, mapPluggyCategory } from "@/lib/core/categories";
import type { CardTransaction } from "@/lib/core/cards";
import { billMonthFor, currentBill, upcomingBills } from "@/lib/core/cards";
import { investmentCategory } from "@/lib/core/investments";

function tx(partial: Partial<FlowTransaction>): FlowTransaction {
  return {
    localDate: "2026-12-05",
    amountCents: 1000,
    accountType: "CREDIT",
    categoryId: "mercado",
    pluggyCategory: null,
    installmentNumber: null,
    isInternalTransfer: false,
    isCardPayment: false,
    isManual: false,
    status: "POSTED",
    ...partial,
  };
}

describe("entradas e saídas", () => {
  it("separa as saídas por tipo", () => {
    const bank = { accountType: "BANK" as const, amountCents: -1000 };
    // Compra no cartão não é saída da conta: entra quando a fatura é paga.
    expect(outflowGroup(tx({}))).toBeNull();
    expect(outflowGroup(tx({ ...bank }))).toBe("mes");
    expect(outflowGroup(tx({ ...bank, categoryId: "pagamento_fatura" }))).toBe("faturas");
    expect(outflowGroup(tx({ ...bank, categoryId: "emprestimos" }))).toBe("emprestimos");
    expect(outflowGroup(tx({ ...bank, categoryId: "impostos" }))).toBe("encargos");
    expect(
      outflowGroup(tx({ accountType: "BANK", amountCents: -5000, categoryId: "investimentos" })),
    ).toBe("aportes");

    expect(outflowGroup(tx({ accountType: "BANK", amountCents: 5000 }))).toBeNull();
    expect(outflowGroup(tx({ ...bank, isInternalTransfer: true }))).toBe("propria");
  });

  it("separa as entradas da conta corrente", () => {
    const bank = { accountType: "BANK" as const, amountCents: 500_000 };
    expect(inflowGroup(tx({ ...bank, categoryId: "receitas", pluggyCategory: "Salary" }))).toBe(
      "salario",
    );
    expect(inflowGroup(tx({ ...bank, categoryId: "transferencias" }))).toBe("pix");
    expect(inflowGroup(tx({ ...bank, categoryId: "receitas", pluggyCategory: "Interests" }))).toBe(
      "rendimentos",
    );
    expect(inflowGroup(tx({ amountCents: -2000 }))).toBeNull();
  });

  it("monta o mês com o que sobrou", () => {
    const flows = summarizeFlows(
      [
        tx({
          accountType: "BANK",
          amountCents: 800_000,
          categoryId: "receitas",
          pluggyCategory: "Salary",
        }),
        tx({ amountCents: 20_000, categoryId: "mercado" }),
        tx({ accountType: "BANK", amountCents: -15_000, categoryId: "mercado" }),
        tx({ accountType: "BANK", amountCents: -10_000, categoryId: "alimentacao" }),
        tx({ accountType: "BANK", amountCents: -30_000, categoryId: "pagamento_fatura" }),
        tx({ accountType: "BANK", amountCents: -100_000, categoryId: "investimentos" }),
        tx({ accountType: "BANK", localDate: "2026-11-30", amountCents: -99_999 }),
      ],
      "2026-12",
    );
    expect(flows.inCents).toBe(800_000);
    expect(flows.outCents).toBe(155_000);
    expect(flows.leftCents).toBe(645_000);
    expect(flows.outflows.map((group) => group.id)).toEqual(["faturas", "mes", "aportes"]);
    expect(flows.monthCategories.map((category) => [category.id, category.cents])).toEqual([
      ["mercado", 15_000],
      ["alimentacao", 10_000],
    ]);
  });
});

describe("categorias de investimento", () => {
  it("põe o Tesouro fora da renda fixa", () => {
    expect(investmentCategory("FIXED_INCOME", "TREASURY")).toBe("tesouro");
    expect(investmentCategory("FIXED_INCOME", "CDB")).toBe("renda_fixa");
    expect(investmentCategory("MUTUAL_FUND", "INVESTMENT_FUND")).toBe("fundos");
    expect(investmentCategory("EQUITY", "REAL_ESTATE_FUND")).toBe("renda_variavel");
    expect(investmentCategory("ETF", "ETF")).toBe("renda_variavel");
    expect(investmentCategory("SECURITY", null)).toBe("previdencia");
    expect(investmentCategory(null, null)).toBe("outros");
  });
});

describe("agente", () => {
  const today = "2026-12-10";

  it("acha valores e categorias", () => {
    expect(findAmountCents("gastei 45 no mercado")).toBe(4500);
    expect(findAmountCents("paguei R$ 1.200,50 de aluguel")).toBe(120_050);
    expect(findAmountCents("sem valor")).toBeNull();
    expect(guessCategory("uber pro trabalho")).toBe("transporte");
    expect(guessCategory("nada a ver")).toBeNull();
  });

  it("entende datas de lembrete", () => {
    expect(findWhen("amanhã", today)).toEqual({ date: "2026-12-11", monthlyDay: null });
    expect(findWhen("dia 5", today)).toEqual({ date: "2027-01-05", monthlyDay: null });
    expect(findWhen("todo dia 10", today)).toEqual({ date: "2026-12-10", monthlyDay: 10 });
    expect(findWhen("15/12", today)).toEqual({ date: "2026-12-15", monthlyDay: null });
  });

  it("anota um gasto", () => {
    expect(interpret("Gastei 45 no mercado", today)).toEqual({
      kind: "anotar",
      amountCents: 4500,
      description: "Mercado",
      categoryId: "mercado",
      date: today,
    });
    const yesterday = interpret("paguei 30 de uber ontem", today);
    expect(yesterday.kind === "anotar" ? yesterday.date : null).toBe("2026-12-09");
  });

  it("cria lembrete", () => {
    expect(interpret("Me lembra do aluguel todo dia 10", today)).toEqual({
      kind: "lembrete",
      title: "Aluguel",
      date: "2026-12-10",
      monthlyDay: 10,
    });
  });

  it("muda a categoria de uma compra", () => {
    expect(interpret("Muda a compra da Amazon para lazer", today)).toEqual({
      kind: "categorizar",
      search: "amazon",
      categoryId: "lazer",
    });
    expect(interpret("essa compra do ifood é mercado, não alimentação", today)).toEqual({
      kind: "categorizar",
      search: "ifood",
      categoryId: "mercado",
    });
  });

  it("responde perguntas", () => {
    expect(interpret("Quanto gastei com mercado este mês?", today)).toEqual({
      kind: "pergunta",
      question: { kind: "gasto_categoria", categoryId: "mercado" },
    });
    expect(interpret("Posso gastar 300 no sábado?", today)).toEqual({
      kind: "pergunta",
      question: { kind: "posso_gastar", amountCents: 30_000 },
    });
    expect(interpret("qual meu saldo?", today)).toEqual({
      kind: "pergunta",
      question: { kind: "saldo" },
    });
    expect(interpret("oi", today)).toEqual({ kind: "ajuda" });
  });
});

describe("fatura do mês", () => {
  const bill = { id: "b1", dueDate: "2026-12-14", closingDate: null, totalCents: 651_471 };
  const open = { cents: 0, closing: "2027-01-07", due: "2027-01-14", status: "aberta" as const };

  it("mostra a fatura fechada que ainda vai vencer", () => {
    expect(currentBill([bill], [], "2026-12-10", open)).toEqual({
      cents: 651_471,
      closing: "2026-12-07",
      due: "2026-12-14",
      status: "fechada",
    });
  });

  it("volta para a aberta depois do vencimento ou do pagamento", () => {
    expect(currentBill([bill], [], "2026-12-15", open)).toBe(open);
    const paid = {
      localDate: "2026-12-09",
      amountCents: -651_471,
      status: "POSTED",
      billId: null,
      isCardPayment: true,
      installmentNumber: null,
      totalInstallments: null,
    };
    expect(currentBill([bill], [paid], "2026-12-10", open)).toBe(open);
  });
});

function parcela(localDate: string, amountCents: number): CardTransaction {
  return {
    localDate,
    amountCents,
    status: "PENDING",
    billId: null,
    isCardPayment: false,
    installmentNumber: 2,
    totalInstallments: 6,
  };
}

describe("próximas faturas", () => {
  it("põe cada lançamento na fatura do primeiro fechamento depois dele", () => {
    expect(billMonthFor("2027-01-31", "2027-01-02")).toBe("2027-02");
    expect(billMonthFor("2027-01-02", "2027-01-02")).toBe("2027-01");
  });

  it("separa as parcelas futuras por fatura, depois da aberta", () => {
    const months = upcomingBills(
      [parcela("2026-12-20", 999), parcela("2027-01-31", 1000), parcela("2027-02-28", 2000)],
      [],
      "2027-01-02",
      "2026-12",
      2,
    );
    expect(months).toEqual([
      { month: "2027-02", cents: 1000 },
      { month: "2027-03", cents: 2000 },
    ]);
  });
});

describe("bancos", () => {
  it("reconhece o banco pelo nome", () => {
    expect(bankFromText("BANCO INTER")?.id).toBe("inter");
    expect(bankFromText("Itau Uniclass Mult MC Black")?.id).toBe("itau");
    expect(bankFromText("international")).toBeNull();
    expect(bankFromText("PLATINUM")).toBeNull();
  });

  it("dá ao cartão o banco da conta do mesmo item", () => {
    const card = { name: "PLATINUM", item_id: "i1" };
    expect(bankOfAccount(card, ["BANCO INTER", "PLATINUM"], "MeuPluggy")?.id).toBe("inter");
    expect(bankOfAccount(card, ["PLATINUM"], "Nubank")?.id).toBe("nubank");
    expect(bankOfAccount(card, ["Sib Bank"], "Sandbox Open Finance")).toBeNull();
  });
});

describe("saídas do mês com dados reais", () => {
  it("conta débito pendente e deixa de fora data futura e transferência entre contas", () => {
    const flows = summarizeFlows(
      [
        tx({ accountType: "BANK", amountCents: -5000, status: "PENDING", localDate: "2026-12-06" }),
        tx({ accountType: "BANK", amountCents: -9000, localDate: "2026-12-31" }),
        tx({ amountCents: 7000, status: "PENDING", localDate: "2026-12-06" }),
        // Par entre duas contas conectadas: some dos dois lados.
        tx({
          accountType: "BANK",
          accountId: "itau",
          amountCents: -70_000,
          pluggyCategory: "Same person transfer",
        }),
        tx({
          accountType: "BANK",
          accountId: "inter",
          amountCents: 70_000,
          localDate: "2026-12-06",
          pluggyCategory: "Same person transfer",
        }),
        // Pix de uma conta dela que não está no Prumo: é dinheiro que entrou.
        tx({
          accountType: "BANK",
          accountId: "itau",
          amountCents: 300_000,
          pluggyCategory: "Same person transfer",
        }),
      ],
      "2026-12",
      "2026-12-10",
    );
    expect(flows.outCents).toBe(5000);
    expect(flows.inCents).toBe(300_000);
    expect(flows.inflows[0]?.id).toBe("propria");
  });

  it("põe juros cobrados, multas e boletos nos lugares certos", () => {
    expect(mapPluggyCategory("Interests charged")).toBe("impostos");
    expect(mapPluggyCategory("Traffic tickets")).toBe("impostos");
    expect(mapPluggyCategory("Accomodation")).toBe("lazer");
    expect(mapPluggyCategory("Transfer - Bank Slip")).toBe("outros");
  });
});

function input(description: string, pluggyCategory: string): CategoryInput {
  return { description, merchantName: null, merchantCnpj: null, pluggyCategory };
}

describe("categoria pelo nome do lançamento", () => {
  it("entrada de parcelamento é pagamento de fatura e refinanciamento é dívida", () => {
    expect(finalCategory(input("Entrada de parcelamento Cartão", "Shopping"), [])).toBe(
      "pagamento_fatura",
    );
    expect(finalCategory(input("PARCELA DE REFINAN01/11", "Shopping"), [])).toBe("emprestimos");
    expect(
      finalCategory(input("IOF REFINANCIAMENTO DE FATURA", "Tax on financial operations"), []),
    ).toBe("impostos");
    expect(finalCategory(input("Mercado Livre", "Shopping"), [])).toBe("compras");
  });
});
