import { describe, expect, it } from "vitest";

import type { LinkedAccount, LinkedMovement } from "@/lib/finance/pluggy";
import {
  accountFacts,
  accountKind,
  accountLabel,
  categoryFor,
  linkedLines,
  movementDay,
  productKind,
} from "@/lib/finance/pluggy";
import { cleanFacts } from "@/lib/finance/statements";

const TODAY = "2026-12-08";

function account(patch: Partial<LinkedAccount>): LinkedAccount {
  return {
    id: "a1",
    type: "BANK",
    subtype: null,
    name: "Conta Corrente",
    marketingName: null,
    number: "0001/12345-6",
    balance: 1520.5,
    creditLimit: null,
    dueDate: null,
    ...patch,
  };
}

function movement(patch: Partial<LinkedMovement>): LinkedMovement {
  return {
    id: "m1",
    date: "2026-12-01T00:00:00.000Z",
    description: "Mercado Bom Preço",
    amount: -80,
    type: "DEBIT",
    status: "POSTED",
    category: "Groceries",
    ...patch,
  };
}

describe("banco conectado", () => {
  it("a conta alimenta o que o extrato alimenta e o cartão o que a fatura alimenta", () => {
    expect(accountKind("BANK")).toBe("conta");
    expect(accountKind("CREDIT")).toBe("fatura");
    expect(accountKind("INVESTMENT")).toBeNull();
    expect(productKind("BANK", "SAVINGS_ACCOUNT")).toBe("conta");
    expect(productKind("CREDIT", "CREDIT_CARD")).toBe("fatura");
  });

  it("da conta vem o saldo de hoje; do cartão vêm a fatura, o vencimento e o limite", () => {
    const current = cleanFacts(accountFacts(account({}), TODAY), "conta", TODAY);
    expect(current.closingBalance).toBe(1520.5);
    expect(current.balanceDate).toBe(TODAY);
    expect(current.invoiceTotal).toBeNull();

    const card = account({
      type: "CREDIT",
      marketingName: "Platinum",
      number: "5678",
      balance: 930.2,
      creditLimit: 5000,
      dueDate: "2026-12-20T00:00:00.000Z",
    });
    const invoice = cleanFacts(accountFacts(card, TODAY), "fatura", TODAY);
    expect(invoice.closingBalance).toBeNull();
    expect(invoice.invoiceTotal).toBe(930.2);
    expect(invoice.dueDate).toBe("2026-12-20");
    expect(invoice.cardLimit).toBe(5000);
    expect(invoice.cardName).toBe("Platinum");
    expect(invoice.cardLastDigits).toBe("5678");
    expect(accountLabel(card, "fatura")).toBe("Cartão conectado · final 5678");
  });

  it("na conta entram entradas e saídas; no cartão só as compras", () => {
    const movements = [
      movement({ id: "saida" }),
      movement({ id: "entrada", amount: 3000, type: "CREDIT", category: "Salary" }),
    ];
    const current = linkedLines(movements, "conta", TODAY);
    expect(current.map((line) => [line.transactionId, line.kind, line.amount])).toEqual([
      ["saida", "gasto", 80],
      ["entrada", "entrada", 3000],
    ]);
    expect(current.at(1)?.category).toBe("Salário");

    const card = linkedLines(
      [
        movement({ id: "compra", amount: 120 }),
        movement({ id: "pagamento", amount: -900, type: "CREDIT" }),
      ],
      "fatura",
      TODAY,
    );
    expect(card.map((line) => line.transactionId)).toEqual(["compra"]);
    expect(card.at(0)?.method).toBe("Crédito");
  });

  it("lançamento que o banco ainda não confirmou e lançamento futuro ficam de fora", () => {
    const lines = linkedLines(
      [
        movement({ id: "pendente", status: "PENDING" }),
        movement({ id: "futuro", date: "2026-12-20T00:00:00.000Z" }),
        movement({ id: "certo" }),
      ],
      "conta",
      TODAY,
    );
    expect(lines.map((line) => line.transactionId)).toEqual(["certo"]);
  });

  it("a compra feita tarde da noite fica no dia em que aconteceu no Brasil", () => {
    expect(movementDay("2026-12-02T01:30:00.000Z")).toBe("2026-12-01");
    expect(movementDay("2026-12-02T00:00:00.000Z")).toBe("2026-12-02");
    expect(movementDay("2026-12-02")).toBe("2026-12-02");
  });

  it("a categoria do banco vira uma categoria do Prumo; a desconhecida fica em Outros", () => {
    expect(categoryFor("Groceries")).toBe("Mercado");
    expect(categoryFor("Food delivery")).toBe("Delivery");
    expect(categoryFor("Credit card payment")).toBe("Pagamento de fatura");
    expect(categoryFor("Transfers")).toBe("Outros");
    expect(categoryFor(null)).toBe("Outros");
  });
});
