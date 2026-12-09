import { describe, expect, it } from "vitest";

import { dailyLimit, limitFor, nextIncomeDate } from "@/lib/finance/daily-limit";
import type { Transaction } from "@/lib/finance/transactions";
import { toIsoDate } from "@/lib/format";
import { readSecretary, secretaryFor } from "@/lib/secretary";
import {
  DEFAULT_FEATURES,
  FEATURES,
  isFeatureCode,
  isFeatureVisible,
  resolveFeatures,
} from "@/lib/shortcuts";

function spend(date: string, amount: number, merchant = "Loja"): Transaction {
  return {
    id: `${date}-${merchant}-${String(amount)}`,
    bankCode: "nubank",
    date,
    time: "20:00",
    merchant,
    description: "Compra",
    category: "Teste",
    amount,
    kind: "gasto",
    method: "Débito",
    source: "conta",
    installments: 1,
    recurring: false,
  };
}

describe("limite diário", () => {
  it("(saldo + receitas previstas − contas a vencer − metas reservadas) ÷ dias até a próxima receita", () => {
    const limit = dailyLimit({
      balance: 3000,
      expectedIncome: 500,
      billsDue: 1200,
      reserved: 300,
      daysUntilIncome: 20,
    });

    expect(limit.amount).toBe(100);
    expect(limit.negative).toBe(false);
  });

  it("resultado negativo exibe zero e um alerta", () => {
    const limit = dailyLimit({
      balance: 500,
      expectedIncome: 0,
      billsDue: 900,
      reserved: 0,
      daysUntilIncome: 10,
    });

    expect(limit.amount).toBe(0);
    expect(limit.negative).toBe(true);
  });

  it("a próxima receita é sempre depois de hoje", () => {
    expect(toIsoDate(nextIncomeDate(new Date(2026, 11, 5), 5))).toBe("2027-01-05");
    expect(toIsoDate(nextIncomeDate(new Date(2026, 11, 4), 5))).toBe("2026-12-05");
    expect(toIsoDate(nextIncomeDate(new Date(2027, 0, 31), 30))).toBe("2027-02-28");
  });

  it("recalcula a cada lançamento: o que foi gasto hoje sai do que resta no dia", () => {
    const today = new Date(2026, 11, 10);
    const source = {
      banks: [],
      cards: [],
      today,
      incomeDay: 20,
      reserved: 0,
    };
    const before = limitFor({ ...source, entries: [] });
    const after = limitFor({ ...source, entries: [spend("2026-12-10", 30)] });

    expect(before.spentToday).toBe(0);
    expect(after.spentToday).toBe(30);
    expect(after.limit.days).toBe(10);
  });

  it("um valor fixo por dia substitui o valor calculado", () => {
    const source = {
      banks: [],
      cards: [],
      today: new Date(2026, 11, 10),
      incomeDay: 20,
      reserved: 500,
      entries: [spend("2026-12-10", 30)],
    };
    const calculated = limitFor(source);
    const fixed = limitFor({ ...source, fixedAmount: 80 });

    expect(calculated.fixed).toBe(false);
    expect(calculated.limit.amount).toBe(0);
    expect(calculated.limit.negative).toBe(true);
    expect(fixed.fixed).toBe(true);
    expect(fixed.limit.amount).toBe(80);
    expect(fixed.limit.negative).toBe(false);
    expect(fixed.leftToday).toBe(50);
    expect(limitFor({ ...source, fixedAmount: null }).fixed).toBe(false);
  });
});

describe("assistente", () => {
  it("masculino recebe o Nick, feminino a Júlia e quem não informa escolhe", () => {
    expect(secretaryFor("homem")).toBe("nick");
    expect(secretaryFor("mulher")).toBe("julia");
    expect(secretaryFor("nao_informar")).toBeNull();
    expect(readSecretary("julia").name).toBe("Júlia");
  });
});

describe("funcionalidades ligadas e desligadas", () => {
  it("sem nada salvo pelo painel, toda funcionalidade começa ligada", () => {
    expect(FEATURES.every((item) => isFeatureVisible(DEFAULT_FEATURES, item.code))).toBe(true);
    expect(isFeatureCode("economia")).toBe(false);
  });

  it("a escolha do painel vale mais que o código, só para a funcionalidade escolhida", () => {
    const flags = resolveFeatures([
      { code: "troca", enabled: false },
      { code: "gastos", enabled: false },
      { code: "nao-existe", enabled: true },
    ]);
    expect(isFeatureVisible(flags, "troca")).toBe(false);
    expect(isFeatureVisible(flags, "gastos")).toBe(false);
    expect(isFeatureVisible(flags, "cartoes")).toBe(true);
    expect(isFeatureCode("nao-existe")).toBe(false);
    expect(isFeatureCode("cartoes")).toBe(true);
  });
});
