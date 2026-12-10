import { describe, expect, it } from "vitest";

import {
  billStatus,
  futureInstallments,
  inferClosingDate,
  limitUsage,
  nextDates,
  openBillCents,
} from "@/lib/core/cards";
import type { Bill, CardTransaction } from "@/lib/core/cards";
import { finalCategory, mapPluggyCategory } from "@/lib/core/categories";
import { isValidCpf, maskCpf } from "@/lib/core/cpf";
import { addDays, addMonths, sameDayPreviousMonth, saoPauloDate } from "@/lib/core/dates";
import { changeForPeriod, chainedReturn, describeRate, periodReturn } from "@/lib/core/investments";
import { consentWarningDays, itemHealth, productProgress } from "@/lib/core/items";
import { formatCents, formatRatio, parseCents, showCents, HIDDEN_VALUE } from "@/lib/core/money";
import { isValidEmail, nextSignedInStep, passwordStrength } from "@/lib/core/onboarding";
import { hidePhone, maskPhone, toE164 } from "@/lib/core/phone-mask";
import { normalizePrumoId } from "@/lib/core/prumo-id";
import { ownersFor, parseScope, scopeKey } from "@/lib/core/scope";
import { summarizeMonth } from "@/lib/core/spending";

function card(partial: Partial<CardTransaction>): CardTransaction {
  return {
    localDate: "2026-12-01",
    amountCents: 1000,
    status: "POSTED",
    billId: null,
    isCardPayment: false,
    installmentNumber: null,
    totalInstallments: null,
    ...partial,
  };
}

describe("datas", () => {
  it("usa o dia de São Paulo", () => {
    expect(saoPauloDate(new Date("2026-12-10T02:30:00Z"))).toBe("2026-12-09");
  });
  it("soma dias e meses", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("limita o mesmo dia do mês anterior", () => {
    expect(sameDayPreviousMonth("2026-03-31")).toBe("2026-02-28");
  });
});

describe("dinheiro", () => {
  it("escreve centavos em reais", () => {
    expect(formatCents(123_456)).toBe("R$ 1.234,56");
    expect(showCents(100, true)).toBe(HIDDEN_VALUE);
    expect(formatRatio(0.0016)).toBe("+0,16%");
    expect(formatRatio(-0.0035)).toBe("−0,35%");
  });
  it("lê valores digitados", () => {
    expect(parseCents("1.250,90")).toBe(125_090);
    expect(parseCents("abc")).toBeNull();
  });
});

describe("cadastro", () => {
  it("valida CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(maskCpf("52998224725")).toBe("529.982.247-25");
  });
  it("valida celular e e-mail no formato", () => {
    expect(toE164("(11) 98765-4321")).toBe("+5511987654321");
    expect(toE164("1187654321")).toBeNull();
    expect(maskPhone("11987654321")).toBe("(11) 98765-4321");
    expect(hidePhone("+5511987654321")).toContain("4321");
    expect(isValidEmail("ana@exemplo.com")).toBe(true);
    expect(isValidEmail("ana@")).toBe(false);
  });
  it("mede a força da senha", () => {
    expect(passwordStrength("curta")).toBe("fraca");
    expect(passwordStrength("Senha#Forte2026")).toBe("forte");
  });
  it("retoma o onboarding no passo que falta", () => {
    const base = {
      displayName: "Ana",
      hasCpf: true,
      phone: "+5511987654321",
      acceptedTerms: true,
      agent: null,
      completed: false,
    };
    expect(nextSignedInStep(base)).toBe("agente");
    expect(nextSignedInStep({ ...base, completed: true })).toBeNull();
    expect(nextSignedInStep({ ...base, hasCpf: false })).toBe("cpf");
  });
  it("normaliza o ID Prumo", () => {
    expect(normalizePrumoId("prm-ab2c-d3ef")).toBe("PRM-AB2C-D3EF");
    expect(normalizePrumoId("xyz")).toBeNull();
  });
});

describe("categorias", () => {
  it("mapeia a categoria da Pluggy", () => {
    expect(mapPluggyCategory("Groceries")).toBe("mercado");
    expect(mapPluggyCategory(null)).toBe("outros");
  });
  it("regra do usuário vence a Pluggy", () => {
    const input = {
      description: "PADARIA DO ZE",
      merchantName: null,
      merchantCnpj: null,
      pluggyCategory: "Groceries",
    };
    expect(
      finalCategory(input, [{ matchText: "padaria", matchCnpj: null, categoryId: "alimentacao" }]),
    ).toBe("alimentacao");
  });
});

describe("gastos do mês", () => {
  it("compara com o mesmo dia do mês anterior", () => {
    const rows = [
      { date: "2026-12-05", categoryId: "mercado", amountCents: 30_000 },
      { date: "2026-12-06", categoryId: "lazer", amountCents: 10_000 },
      { date: "2026-11-05", categoryId: "mercado", amountCents: 20_000 },
      { date: "2026-11-20", categoryId: "mercado", amountCents: 99_999 },
    ];
    const summary = summarizeMonth(rows, "2026-12", "2026-12-10");
    expect(summary.totalCents).toBe(40_000);
    expect(summary.previousCents).toBe(20_000);
    expect(summary.change).toBe(1);
    expect(summary.categories[0]?.id).toBe("mercado");
  });
});

describe("cartões", () => {
  const bills: Array<Bill> = [
    { id: "b1", dueDate: "2026-12-15", closingDate: null, totalCents: 50_000 },
  ];
  it("infere o fechamento 7 dias antes do vencimento", () => {
    expect(
      inferClosingDate(
        bills[0] ?? { id: "", dueDate: "2026-12-15", closingDate: null, totalCents: 0 },
      ),
    ).toBe("2026-12-08");
  });
  it("soma a fatura aberta depois do fechamento", () => {
    const txs = [
      card({ localDate: "2026-12-05", billId: "b1" }),
      card({ localDate: "2026-12-09", amountCents: 2500 }),
    ];
    expect(openBillCents(txs, bills, "2026-12-10")).toBe(2500);
    // Parcela com data depois do próximo fechamento é de uma fatura futura.
    const future = [...txs, card({ localDate: "2027-03-10", amountCents: 9999 })];
    expect(openBillCents(future, bills, "2026-12-10", "2027-01-08")).toBe(2500);
    expect(nextDates(bills, "2026-12-10", null).due).toBe("2027-01-15");
  });
  it("marca a fatura paga quando os pagamentos cobrem o total", () => {
    const bill = bills[0] ?? { id: "", dueDate: "2026-12-15", closingDate: null, totalCents: 0 };
    expect(
      billStatus(
        bill,
        [card({ localDate: "2026-12-12", amountCents: -50_000, isCardPayment: true })],
        "2026-12-13",
      ),
    ).toBe("paga");
    expect(billStatus(bill, [], "2026-12-13")).toBe("fechada");
    expect(billStatus(bill, [], "2026-12-16")).toBe("atrasada");
    // Pagamento lançado com outro nome (sem a marca de pagamento de fatura) também conta.
    expect(
      billStatus(
        bill,
        [card({ localDate: "2026-12-12", amountCents: -10_000, description: "VL FAT EF" })],
        "2026-12-16",
      ),
    ).toBe("paga");
    expect(billStatus({ ...bill, paid: true }, [], "2026-12-16")).toBe("paga");
    // Fatura parcelada conta como paga, mesmo que o crédito não cubra o total.
    expect(
      billStatus(
        bill,
        [
          card({
            localDate: "2026-12-12",
            amountCents: -100,
            description: "CREDITO POR PARCELAMENTO",
          }),
        ],
        "2026-12-16",
      ),
    ).toBe("paga");
  });
  it("avisa uso alto do limite", () => {
    expect(limitUsage(100_000, 85_000, null)?.high).toBe(true);
    expect(limitUsage(null, 1, 1)).toBeNull();
  });
  it("projeta parcelas futuras", () => {
    const months = futureInstallments(
      [
        card({
          localDate: "2026-12-03",
          installmentNumber: 2,
          totalInstallments: 4,
          amountCents: 5000,
        }),
      ],
      "2026-12",
      3,
    );
    expect(months.map((month) => month.cents)).toEqual([5000, 5000, 0]);
  });
});

describe("investimentos", () => {
  it("desconta aportes da rentabilidade", () => {
    expect(periodReturn(100_000, 111_000, 10_000)).toBeCloseTo(1000 / 110_000);
    expect(periodReturn(0, 0, 0)).toBeNull();
  });
  it("encadeia os dias", () => {
    const points = [
      { date: "2026-12-01", grossCents: 100_000, flowsCents: 0 },
      { date: "2026-12-02", grossCents: 110_000, flowsCents: 0 },
      { date: "2026-12-03", grossCents: 121_000, flowsCents: 0 },
    ];
    expect(chainedReturn(points)).toBeCloseTo(0.21);
    expect(changeForPeriod(points, 121_000, "2026-12-03", "1D").deltaCents).toBe(11_000);
  });
  it("descreve a taxa", () => {
    expect(describeRate(110, "CDI", null)).toBe("110% do CDI");
    expect(describeRate(null, null, 12.4)).toBe("12,4% a.a.");
  });
});

describe("bancos conectados", () => {
  it("lê a saúde do item", () => {
    expect(itemHealth({ status: "UPDATED", identityMatch: "match", consentExpiresAt: null })).toBe(
      "ok",
    );
    expect(
      itemHealth({ status: "UPDATED", identityMatch: "mismatch", consentExpiresAt: null }),
    ).toBe("blocked");
    expect(itemHealth({ status: "LOGIN_ERROR", identityMatch: null, consentExpiresAt: null })).toBe(
      "reconnect",
    );
  });
  it("avisa o consentimento perto de vencer", () => {
    expect(consentWarningDays("2027-01-05T00:00:00Z", "2026-12-10")).toBe(26);
    expect(consentWarningDays("2027-06-05T00:00:00Z", "2026-12-10")).toBeNull();
  });
  it("mostra o progresso por produto", () => {
    expect(productProgress({ transactions: { isUpdated: true } }, "transactions", "UPDATING")).toBe(
      "pronto",
    );
    expect(productProgress(null, "accounts", "UPDATING")).toBe("sincronizando");
  });
});

describe("escopo da conta compartilhada", () => {
  it("só inclui quem deu a permissão", () => {
    const grants = [{ ownerId: "b", permissions: ["gastos"] }];
    expect(ownersFor(parseScope("together"), "a", grants, "gastos")).toEqual(["a", "b"]);
    expect(ownersFor(parseScope("user:b"), "a", grants, "saldos")).toEqual([]);
    expect(scopeKey(parseScope("qualquer"))).toBe("me");
  });
});
