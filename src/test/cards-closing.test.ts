import { describe, expect, it } from "vitest";

import {
  expectedInstallmentsCents,
  nextDates,
  openBillCents,
  withClosingDates,
} from "@/lib/core/cards";
import type { Bill, CardTransaction } from "@/lib/core/cards";

function tx(
  localDate: string,
  amountCents: number,
  extra: Partial<CardTransaction> = {},
): CardTransaction {
  return {
    localDate,
    amountCents,
    status: "POSTED",
    billId: null,
    isCardPayment: false,
    installmentNumber: null,
    totalInstallments: null,
    ...extra,
  };
}

const NOVEMBER: Bill = {
  id: "nov",
  dueDate: "2026-11-30",
  closingDate: null,
  totalCents: 10_000,
};

describe("fatura sem data de fechamento (ex.: Bradesco)", () => {
  const transactions = [
    tx("2026-11-18", 5000, { billId: "nov" }),
    tx("2026-11-20", 3000),
    tx("2026-11-25", 2000),
  ];

  it("usa a última compra da fatura como fechamento", () => {
    const bills = withClosingDates([NOVEMBER], transactions);
    expect(bills[0]?.closingDate).toBe("2026-11-18");
    expect(nextDates(bills, "2026-12-11", null)).toEqual({
      closing: "2026-12-18",
      due: "2026-12-30",
    });
  });

  it("conta na fatura aberta as compras logo depois do fechamento real", () => {
    const bills = withClosingDates([NOVEMBER], transactions);
    expect(openBillCents(transactions, bills, "2026-12-11", "2026-12-18")).toBe(5000);
    expect(openBillCents(transactions, [NOVEMBER], "2026-12-11", "2026-12-23")).toBe(2000);
  });
});

describe("parcelas que o banco ainda vai lançar", () => {
  const bills = [{ ...NOVEMBER, closingDate: "2026-11-18" }];

  it("prevê a próxima parcela só de compra que já veio parcelada em 2 faturas seguidas", () => {
    const transactions = [
      tx("2026-10-10", 10_000, {
        billId: "out",
        description: "LOJA",
        installmentNumber: 1,
        totalInstallments: 3,
      }),
      tx("2026-11-05", 5000, {
        billId: "nov",
        description: "NOVA",
        installmentNumber: 1,
        totalInstallments: 3,
      }),
      tx("2026-11-10", 10_000, {
        billId: "nov",
        description: "LOJA",
        installmentNumber: 2,
        totalInstallments: 3,
      }),
      tx("2026-11-11", 4000, {
        billId: "nov",
        description: "ULTIMA",
        installmentNumber: 3,
        totalInstallments: 3,
      }),
    ];
    expect(expectedInstallmentsCents(transactions, bills, "2026-12-11")).toBe(10_000);
  });

  it("não conta de novo a parcela que o banco já mandou (com ou sem 03/06 no nome)", () => {
    const transactions = [
      tx("2026-11-10", 10_000, {
        billId: "nov",
        description: "LOJA 02/03",
        installmentNumber: 2,
        totalInstallments: 3,
      }),
      tx("2026-12-31", 10_000, {
        description: "LOJA 03/03",
        installmentNumber: 3,
        totalInstallments: 3,
      }),
    ];
    expect(expectedInstallmentsCents(transactions, bills, "2026-12-11")).toBe(0);
  });
});

describe("fatura aberta com parcelamento de fatura (Nubank)", () => {
  const dec: Bill = { id: "dez", dueDate: "2026-12-16", closingDate: "2026-12-08", totalCents: 186_658 };

  it("soma as parcelas do parcelamento de fatura e ignora o crédito de parcelamento", () => {
    const transactions = [
      tx("2026-12-08", 1509, { billId: "dez" }),
      tx("2026-12-14", -144_430, { isCardPayment: true, description: "Pagamento recebido" }),
      tx("2026-12-14", -42_228, { description: "Crédito de parcelamento" }),
      tx("2026-12-14", 18_351, {
        isCardPayment: true,
        description: "Parcelamento de Fatura",
        installmentNumber: 1,
        totalInstallments: 3,
      }),
      tx("2026-12-18", 19_483, { description: "Compra", installmentNumber: 3, totalInstallments: 9 }),
      tx("2026-12-20", -500, { description: "Estorno de compra" }),
    ];
    expect(openBillCents(transactions, [dec], "2026-12-18", "2027-01-08")).toBe(18_351 + 19_483 - 500);
  });
});
