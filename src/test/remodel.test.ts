import { describe, expect, it } from "vitest";

import { cutsFor, planCuts, subscriptionsOf } from "@/lib/finance/cuts";
import type { LimitDetail } from "@/lib/finance/daily-limit";
import { arrivalMonth, monthlyFor, monthsBetween, reservedFor } from "@/lib/finance/goals";
import { biggestGroupRise, fromSource, groupOf, groupTotals } from "@/lib/finance/groups";
import { installmentFor, rankOffers, swapDeadline, swapStage } from "@/lib/finance/loans";
import { buildNotes, dailyPace, outlookWith, paceWithSaving } from "@/lib/finance/outlook";
import { replyFor } from "@/lib/finance/requests";
import { notedSpending } from "@/lib/finance/statements";
import type { Transaction } from "@/lib/finance/transactions";
import { toIsoDate } from "@/lib/format";

const TODAY = new Date(2026, 11, 6);

function entry(
  date: string,
  amount: number,
  merchant: string,
  category: string,
  method: Transaction["method"] = "Crédito",
): Transaction {
  return {
    id: `${date}-${merchant}-${String(amount)}`,
    bankCode: "nubank",
    date,
    time: "12:00",
    merchant,
    description: merchant,
    category,
    amount,
    kind: "gasto",
    method,
    source: method === "Crédito" ? "fatura" : "conta",
    installments: 1,
    recurring: false,
  };
}

function everyMonth(amount: number, merchant: string, category: string): Array<Transaction> {
  return ["2026-08-10", "2026-09-10", "2026-10-10", "2026-11-10"].map((date) =>
    entry(date, amount, merchant, category),
  );
}

describe("ritmo e até onde o dinheiro vai", () => {
  it("com R$ 2.700 livres em 30 dias e ritmo de R$ 108, faltam R$ 540 e o dinheiro acaba em 31 de dezembro", () => {
    const outlook = outlookWith(2700, 30, 108, TODAY);
    expect(outlook.covers).toBe(false);
    expect(outlook.shortfall).toBe(540);
    expect(outlook.lastsUntil).toBe("2026-12-31");
  });

  it("um corte de R$ 190 por mês leva o ritmo de R$ 108 para R$ 102 e dá um dia a mais", () => {
    const pace = paceWithSaving(108, 190);
    expect(Math.round(pace)).toBe(102);
    expect(outlookWith(2700, 30, pace, TODAY).lastsUntil).toBe("2027-01-01");
  });

  it("no ritmo abaixo do limite, o dinheiro chega e sobra", () => {
    const outlook = outlookWith(2700, 30, 80, TODAY);
    expect(outlook.covers).toBe(true);
    expect(outlook.leftover).toBe(300);
    expect(buildNotes({ outlook, incomeDay: 5, videoCount: 1, videoTotal: 0, rise: null })).toEqual(
      [{ code: "sobra", headline: "R$ 300", text: "sobram no dia 5, no seu ritmo" }],
    );
  });

  it("o ritmo é a média dos 30 dias antes de hoje, sem contas fixas", () => {
    const entries = [
      entry("2026-12-01", 600, "Mercado", "Mercado"),
      entry("2026-11-20", 300, "Bar", "Lazer"),
      entry("2026-11-10", 2000, "Aluguel", "Moradia"),
      entry("2026-12-06", 90, "Hoje", "Lazer"),
      entry("2026-10-01", 900, "Antigo", "Lazer"),
    ];
    expect(dailyPace(entries, TODAY)).toBe(30);
  });
});

describe("cortes e assinaturas", () => {
  const delivery = Array.from({ length: 11 }, (_unused, index) =>
    entry(
      `2026-11-${String(index + 1).padStart(2, "0")}`,
      index === 0 ? 48.6 : 48,
      "iFood",
      "Delivery",
    ),
  );
  const entries = [
    ...delivery,
    ...everyMonth(149.9, "Smart Fit", "Academia"),
    ...everyMonth(44.9, "Netflix", "Assinaturas"),
    ...everyMonth(39.9, "Max", "Assinaturas"),
    ...everyMonth(19.9, "Prime Video", "Assinaturas"),
    entry("2026-11-22", 34.9, "Canva Pro", "Assinaturas"),
    entry("2026-10-12", 21.9, "Spotify", "Assinaturas"),
    entry("2026-11-12", 23.9, "Spotify", "Assinaturas"),
  ];

  it("11 pedidos de delivery somando R$ 528,60 sugerem 4 a menos: R$ 190 por mês", () => {
    const cut = cutsFor(entries, "2026-11").find((item) => item.code === "delivery");
    expect(cut?.saving).toBe(190);
    expect(cut?.lead).toBe("4 pedidos a menos por mês deixam");
  });

  it("academia sugere a mensalidade inteira e três vídeos sugerem um a menos", () => {
    const cuts = cutsFor(entries, "2026-11");
    expect(cuts.find((item) => item.code === "academia")?.saving).toBe(150);
    expect(cuts.find((item) => item.code === "video")?.saving).toBe(40);
    expect(cuts.find((item) => item.code === "nova")?.name).toBe("Canva Pro");
  });

  it("marca o que é repetido, o que começou agora e o que subiu", () => {
    const tags = new Map(
      subscriptionsOf(entries, "2026-11").map((item) => [
        item.merchant,
        item.tags.map((tag) => tag.label),
      ]),
    );
    expect(tags.get("Netflix")).toEqual(["Repetida"]);
    expect(tags.get("Canva Pro")).toEqual(["Cobrança nova"]);
    expect(tags.get("Spotify")).toEqual(["Subiu 9%"]);
    expect(tags.get("Smart Fit")).toEqual([]);
  });

  it("o plano soma só o que a pessoa escolheu e esquece o que ela dispensou", () => {
    const plan = planCuts(cutsFor(entries, "2026-11"), [
      { code: "delivery", status: "plano" },
      { code: "academia", status: "dispensado" },
    ]);
    expect(plan.plannedSaving).toBe(190);
    expect(plan.open.some((cut) => cut.code === "academia")).toBe(false);
    expect(plan.possible).toBe(190 + 40 + 35);
  });
});

describe("metas", () => {
  const trip = { name: "Viagem", target: 6000, saved: 2400, monthly: 300 };

  it("faltando R$ 3.600 a R$ 300 por mês, chega em dezembro de 2027", () => {
    expect(arrivalMonth(trip, TODAY)).toBe("2027-12");
  });

  it("guardando também os R$ 190 do delivery, chega 4 meses antes", () => {
    const faster = arrivalMonth(trip, TODAY, 190);
    expect(faster).toBe("2027-08");
    expect(monthsBetween(faster ?? "", "2027-12")).toBe(4);
  });

  it("sem valor por mês não há data, e a meta de R$ 3 mil até julho pede R$ 429 por mês", () => {
    expect(arrivalMonth({ ...trip, monthly: 0 }, TODAY)).toBeNull();
    expect(monthlyFor(3000, "2027-07", TODAY)).toBe(429);
  });

  it("o limite do dia reserva o valor mensal das metas", () => {
    expect(reservedFor([trip, { ...trip, monthly: 100 }], 50)).toBe(400);
    expect(reservedFor([], 50)).toBe(50);
  });
});

describe("troca de empréstimo", () => {
  it("R$ 5.400 em 15 parcelas a 6,4% ao mês dão R$ 571; a 2,9%, R$ 449", () => {
    expect(installmentFor(5400, 6.4, 15)).toBe(571);
    expect(installmentFor(5400, 2.9, 15)).toBe(449);
  });

  it("as ofertas seguem o custo total, não a comissão", () => {
    const offers = rankOffers({
      bankCode: "itau",
      bankName: "Itaú",
      kind: "crédito pessoal sem garantia",
      monthlyRate: 6.4,
      yearlyCost: 116,
      balance: 5400,
      installments: 15,
    });
    expect(offers.map((offer) => offer.code)).toEqual(["raiz", "ponte", "lume"]);
    expect(offers.map((offer) => offer.installment)).toEqual([449, 466, 482]);
    expect(offers[0]?.saving).toBe(122);
    expect(offers[0]?.totalSaving).toBe(1830);
  });

  it("o prazo é de 5 dias úteis e as etapas seguem o que a pessoa confirmou", () => {
    expect(toIsoDate(swapDeadline(new Date(2026, 11, 4)))).toBe("2026-12-11");
    expect(swapStage({ offerCode: null, openedAt: null, acceptedAt: null })).toBe("ofertas");
    expect(swapStage({ offerCode: "raiz", openedAt: "2026-12-06", acceptedAt: null })).toBe(
      "pedido",
    );
    expect(swapStage({ offerCode: "raiz", openedAt: "2026-12-06", acceptedAt: "2026-12-07" })).toBe(
      "aceito",
    );
  });
});

describe("pedidos ao assistente", () => {
  const limit: LimitDetail = {
    limit: { amount: 90, negative: false, available: 2700, days: 30 },
    fixed: false,
    balance: 7280,
    incomes: [],
    bills: [],
    reserved: 300,
    nextIncome: "2027-01-05",
    spentToday: 0,
    leftToday: 90,
  };
  const context = { today: TODAY, limit, entries: [entry("2026-11-10", 50, "iFood", "Delivery")] };
  const empty = { amount: null, category: "", merchant: "", day: "", name: "" };

  it("gastar R$ 300 deixa R$ 2.400 e R$ 83 por dia nos outros dias", () => {
    const reply = replyFor({ ...empty, verb: "perguntar", amount: 300 }, context);
    expect(reply.answer).toContain("Ficam R$ 2.400");
    expect(reply.answer).toContain("R$ 83 por dia nos outros dias");
    expect(reply.action).toBeNull();
  });

  it("anotar pede confirmação e nunca muda nada sem valor", () => {
    const noted = replyFor({ ...empty, verb: "anotar", amount: 45, category: "Mercado" }, context);
    expect(noted.action).toEqual({
      kind: "gasto",
      text: "Mercado",
      amount: 45,
      category: "Mercado",
      day: "2026-12-06",
    });
    expect(noted.detail).toContain("hoje ainda cabem");
    expect(replyFor({ ...empty, verb: "anotar" }, context).action).toBeNull();
  });

  it("corrigir só vale para uma loja do extrato e uma categoria da lista", () => {
    const fixed = replyFor(
      { ...empty, verb: "corrigir", merchant: "ifood", category: "Lazer" },
      context,
    );
    expect(fixed.action).toEqual({ kind: "categoria", merchant: "iFood", category: "Lazer" });
    expect(
      replyFor({ ...empty, verb: "corrigir", merchant: "Loja X", category: "Lazer" }, context)
        .action,
    ).toBeNull();
  });
});

describe("raio-x", () => {
  it("cada categoria cai em um dos sete grupos", () => {
    expect(groupOf("Contas de casa")).toBe("Moradia");
    expect(groupOf("Academia")).toBe("Assinaturas");
    expect(groupOf("Pet")).toBe("Outros");
  });

  it("Cartão mostra o crédito; Conta, o débito e o Pix", () => {
    const entries = [
      entry("2026-11-01", 10, "A", "Lazer", "Crédito"),
      entry("2026-11-02", 20, "B", "Lazer", "Pix"),
      entry("2026-11-03", 30, "C", "Lazer", "Débito"),
    ];
    expect(fromSource(entries, "cartao").map((item) => item.merchant)).toEqual(["A"]);
    expect(fromSource(entries, "conta").map((item) => item.merchant)).toEqual(["B", "C"]);
  });

  it("um gasto anotado entra na conta; um lembrete, não", () => {
    const rows = [
      {
        id: "1",
        kind: "gasto",
        text: "Almoço",
        amount: 30,
        category: "Restaurantes",
        day: "2026-12-06",
      },
      {
        id: "2",
        kind: "lembrete",
        text: "Aluguel",
        amount: null,
        category: "Outros",
        day: "2026-12-10",
      },
    ];
    expect(notedSpending(rows, "2026-12-06").map((item) => item.merchant)).toEqual(["Almoço"]);
  });
});

describe("comparação com o mês anterior", () => {
  it("só aponta aumento quando o mês anterior também foi enviado", () => {
    const november = [entry("2026-11-10", 2000, "Aluguel", "Moradia")];
    expect(biggestGroupRise(groupTotals(november, "2026-11"))).toBeNull();

    const withOctober = [...november, entry("2026-10-10", 1500, "Aluguel", "Moradia")];
    expect(biggestGroupRise(groupTotals(withOctober, "2026-11"))).toMatchObject({
      group: "Moradia",
      change: 500,
    });
  });
});
