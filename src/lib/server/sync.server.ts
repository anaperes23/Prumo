// Sincronização de um banco conectado: lê tudo da Pluggy e grava nas tabelas do Prumo.
// O dono é sempre o clientUserId que a Pluggy guardou no item, nunca quem chamou.
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Json } from "@/integrations/supabase/types";
import type { CategoryId, CategoryRule } from "@/lib/core/categories";
import { finalCategory, isCategoryId } from "@/lib/core/categories";
import { addDays, saoPauloDate, todayInSaoPaulo } from "@/lib/core/dates";
import { toCents } from "@/lib/core/money";
import type {
  PluggyAccount,
  PluggyBill,
  PluggyInvestment,
  PluggyItem,
  PluggyTransaction,
} from "@/lib/server/pluggy.server";
import {
  fetchAccounts,
  fetchBills,
  fetchIdentityDocument,
  fetchInvestments,
  fetchItem,
  fetchTransactions,
} from "@/lib/server/pluggy.server";
import { hashDocument } from "@/lib/server/secrets.server";

export type SyncTrigger = "webhook" | "manual" | "job" | "connect";

export interface SyncResult {
  readonly status: "synced" | "pending" | "removed" | "refused";
  readonly accounts: number;
  readonly transactions: number;
}

// Primeira carga: 12 meses. Depois, 45 dias para pegar lançamentos que mudam de pendente para lançado.
const FIRST_DAYS = 365;
const UPDATE_DAYS = 45;
const READY = new Set(["UPDATED"]);

function cents(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : toCents(value);
}

function day(value: string | null | undefined): string | null {
  return value === null || value === undefined || value === ""
    ? null
    : saoPauloDate(new Date(value));
}

const jsonSchema: z.ZodType<Json> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonSchema),
    z.record(z.string(), jsonSchema),
  ]),
);

// Guarda como JSON o que a Pluggy mandou em formato livre (statusDetail, encargos da fatura).
function toJson(value: PluggyItem["statusDetail"] | PluggyBill["financeCharges"]): Json {
  const text = JSON.stringify(value ?? null);
  const raw: unknown = JSON.parse(text);
  const parsed = jsonSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

async function saveItem(item: PluggyItem, userId: string): Promise<void> {
  const { error } = await supabaseAdmin.from("pluggy_items").upsert({
    id: item.id,
    user_id: userId,
    connector_id: item.connector.id,
    connector_name: item.connector.name,
    connector_logo: item.connector.imageUrl ?? null,
    connector_color: item.connector.primaryColor ?? null,
    is_open_finance: item.connector.isOpenFinance === true,
    status: item.status,
    execution_status: item.executionStatus ?? null,
    status_detail: toJson(item.statusDetail),
    last_updated_at: item.lastUpdatedAt ?? null,
    next_auto_sync_at: item.nextAutoSyncAt ?? null,
    consent_expires_at: item.consentExpiresAt ?? null,
  });
  if (error !== null) {
    throw new Error("Não foi possível salvar o banco conectado.");
  }
}

// Confere o CPF do titular com o do cadastro. Divergente bloqueia o banco nos totais e no compartilhamento.
async function checkIdentity(itemId: string, userId: string): Promise<void> {
  const { data: profile } = await supabaseAdmin
    .from("profiles")
    .select("cpf_hash")
    .eq("user_id", userId)
    .maybeSingle();
  let match: "match" | "mismatch" | "unavailable" = "unavailable";
  try {
    const document = await fetchIdentityDocument(itemId);
    if (document !== null && profile !== null && profile.cpf_hash !== null) {
      match = hashDocument(document) === profile.cpf_hash ? "match" : "mismatch";
    }
  } catch {
    match = "unavailable";
  }
  await supabaseAdmin
    .from("pluggy_items")
    .update({ identity_match: match, identity_checked_at: new Date().toISOString() })
    .eq("id", itemId);
}

async function saveAccounts(
  itemId: string,
  userId: string,
  accounts: ReadonlyArray<PluggyAccount>,
): Promise<void> {
  const now = new Date().toISOString();
  const rows = accounts.map((account) => {
    const credit = account.type === "CREDIT";
    const limit = cents(account.creditData?.creditLimit);
    const available = cents(account.creditData?.availableCreditLimit);
    return {
      id: account.id,
      item_id: itemId,
      user_id: userId,
      type: credit ? "CREDIT" : "BANK",
      subtype: account.subtype ?? null,
      name: account.marketingName ?? account.name ?? null,
      number_last4:
        account.number === null || account.number === undefined
          ? null
          : account.number.replaceAll(/\D/gu, "").slice(-4),
      balance_cents: cents(account.balance),
      currency: account.currencyCode ?? "BRL",
      owner_name: account.owner ?? null,
      tax_number_hash:
        account.taxNumber === null || account.taxNumber === undefined
          ? null
          : hashDocument(account.taxNumber),
      credit_limit_cents: limit,
      available_limit_cents: available,
      brand: account.creditData?.brand ?? null,
      level: account.creditData?.level ?? null,
      due_date: day(account.creditData?.balanceDueDate),
      minimum_payment_cents: cents(account.creditData?.minimumPayment),
      balance_checked_at: now,
    };
  });
  if (rows.length === 0) {
    return;
  }
  await supabaseAdmin.from("accounts").upsert(rows);
  const today = todayInSaoPaulo();
  const snapshots = rows.flatMap((row) =>
    row.type === "BANK" && row.balance_cents !== null
      ? [{ account_id: row.id, date: today, user_id: userId, balance_cents: row.balance_cents }]
      : [],
  );
  if (snapshots.length > 0) {
    await supabaseAdmin.from("balance_snapshots").upsert(snapshots);
  }
}

function plain(text: string | null | undefined): string {
  return (text ?? "").toLowerCase();
}

function isCardPayment(credit: boolean, tx: PluggyTransaction): boolean {
  const category = plain(tx.category);
  return (
    (credit &&
      tx.amount < 0 &&
      (category.includes("credit card payment") || plain(tx.description).includes("pagamento"))) ||
    category === "credit card payment"
  );
}

function isInternalTransfer(tx: PluggyTransaction): boolean {
  const category = plain(tx.category);
  return (
    category.includes("same person") ||
    category.includes("same ownership") ||
    category.includes("mesma titularidade")
  );
}

async function readRules(userId: string): Promise<ReadonlyArray<CategoryRule>> {
  const { data } = await supabaseAdmin
    .from("category_rules")
    .select("match_text, match_cnpj, category_id")
    .eq("user_id", userId);
  return (data ?? []).flatMap((rule) =>
    isCategoryId(rule.category_id)
      ? [{ matchText: rule.match_text, matchCnpj: rule.match_cnpj, categoryId: rule.category_id }]
      : [],
  );
}

async function saveTransactions(
  itemId: string,
  userId: string,
  account: PluggyAccount,
  transactions: ReadonlyArray<PluggyTransaction>,
  rules: ReadonlyArray<CategoryRule>,
): Promise<number> {
  if (transactions.length === 0) {
    return 0;
  }
  const credit = account.type === "CREDIT";
  const { data: kept } = await supabaseAdmin
    .from("transactions")
    .select("id, category_id")
    .eq("account_id", account.id)
    .eq("user_category_override", true);
  const manual = new Map((kept ?? []).map((row) => [row.id, row.category_id]));

  const rows = transactions.map((tx) => {
    const cardPayment = isCardPayment(credit, tx);
    const internal = isInternalTransfer(tx);
    let category: CategoryId = finalCategory(
      {
        description: tx.description ?? "",
        merchantName: tx.merchant?.businessName ?? tx.merchant?.name ?? null,
        merchantCnpj: tx.merchant?.cnpj ?? null,
        pluggyCategory: tx.category ?? null,
      },
      rules,
    );
    if (cardPayment) {
      category = "pagamento_fatura";
    } else if (internal) {
      category = "transferencias";
    } else if (
      !credit &&
      tx.type === "CREDIT" &&
      category !== "investimentos" &&
      category !== "transferencias"
    ) {
      category = "receitas";
    }
    const override = manual.get(tx.id);
    const meta = tx.creditCardMetadata;
    const counterparty =
      tx.type === "DEBIT"
        ? tx.paymentData?.receiver?.documentNumber?.value
        : tx.paymentData?.payer?.documentNumber?.value;
    return {
      id: tx.id,
      account_id: account.id,
      item_id: itemId,
      user_id: userId,
      occurred_at: tx.date,
      local_date: saoPauloDate(new Date(tx.date)),
      description: tx.description ?? tx.descriptionRaw ?? "Lançamento",
      description_raw: tx.descriptionRaw ?? null,
      amount_cents: toCents(amountInAccount(tx, account.currencyCode ?? "BRL")),
      type: tx.type === "CREDIT" ? "CREDIT" : "DEBIT",
      status: tx.status === "PENDING" ? "PENDING" : "POSTED",
      pluggy_category: tx.category ?? null,
      pluggy_category_id: tx.categoryId ?? null,
      category_id: override ?? category,
      user_category_override: override !== undefined,
      merchant_name: tx.merchant?.businessName ?? tx.merchant?.name ?? null,
      merchant_cnpj: tx.merchant?.cnpj ?? null,
      payment_method: tx.paymentData?.paymentMethod ?? null,
      counterparty_cpf_hash:
        counterparty === null || counterparty === undefined || counterparty === ""
          ? null
          : hashDocument(counterparty),
      installment_number: meta?.installmentNumber ?? null,
      total_installments: meta?.totalInstallments ?? null,
      purchase_date: day(meta?.purchaseDate),
      bill_id: meta?.billId ?? null,
      is_internal_transfer: internal,
      is_card_payment: cardPayment,
      is_manual: false,
    };
  });
  const CHUNK = 500;
  const chunks = Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, index) =>
    rows.slice(index * CHUNK, (index + 1) * CHUNK),
  );
  const results = await Promise.all(
    chunks.map((chunk) => supabaseAdmin.from("transactions").upsert(chunk)),
  );
  if (results.some((result) => result.error !== null)) {
    throw new Error("Não foi possível salvar as transações.");
  }
  return rows.length;
}

async function saveBills(userId: string, account: PluggyAccount): Promise<void> {
  const bills = await fetchBills(account.id);
  if (bills.length === 0) {
    return;
  }
  await supabaseAdmin.from("bills").upsert(
    bills.map((bill) => ({
      id: bill.id,
      account_id: account.id,
      user_id: userId,
      due_date: day(bill.dueDate) ?? bill.dueDate.slice(0, 10),
      closing_date: null,
      total_cents: toCents(bill.totalAmount),
      minimum_cents: cents(bill.minimumPaymentAmount),
      finance_charges: toJson(bill.financeCharges),
      paid: null,
    })),
  );
}

function flowSign(type: string | null | undefined): number {
  const kind = plain(type);
  if (kind === "buy" || kind === "deposit" || kind === "aplicacao" || kind === "credit") {
    return 1;
  }
  if (kind === "sell" || kind === "withdrawal" || kind === "resgate" || kind === "debit") {
    return -1;
  }
  return 0;
}

async function saveInvestments(
  itemId: string,
  userId: string,
  investments: ReadonlyArray<PluggyInvestment>,
): Promise<void> {
  if (investments.length === 0) {
    return;
  }
  const now = new Date().toISOString();
  await supabaseAdmin.from("investments").upsert(
    investments.map((inv) => ({
      id: inv.id,
      item_id: itemId,
      user_id: userId,
      name: inv.name,
      code: inv.code ?? null,
      type: inv.type ?? null,
      subtype: inv.subtype ?? null,
      issuer: inv.issuer ?? null,
      gross_cents: toCents(inv.balance ?? 0),
      net_cents: cents(inv.amount),
      original_cents: cents(inv.amountOriginal),
      rate: inv.rate ?? null,
      rate_type: inv.rateType ?? null,
      fixed_annual_rate: inv.fixedAnnualRate ?? null,
      due_date: day(inv.dueDate),
      status: inv.status ?? "ACTIVE",
      last_value_date: day(inv.date),
    })),
  );
  await supabaseAdmin.from("investment_snapshots").upsert(
    investments.map((inv) => ({
      investment_id: inv.id,
      taken_at: now,
      user_id: userId,
      gross_cents: toCents(inv.balance ?? 0),
      net_cents: cents(inv.amount),
      source: "sync",
    })),
  );
  const movements = investments.flatMap((inv) =>
    (inv.transactions ?? []).flatMap((tx) =>
      tx.id === null || tx.id === undefined
        ? []
        : [
            {
              id: tx.id,
              investment_id: inv.id,
              user_id: userId,
              type: tx.movementType ?? tx.type ?? null,
              date: day(tx.date) ?? tx.date.slice(0, 10),
              amount_cents: toCents(tx.amount ?? tx.value ?? 0),
              quantity: tx.quantity ?? null,
            },
          ],
    ),
  );
  if (movements.length > 0) {
    await supabaseAdmin.from("investment_transactions").upsert(movements);
    // Fluxos reconstruídos a partir das movimentações: + aporte, − resgate.
    const ids = investments.map((inv) => inv.id);
    await supabaseAdmin
      .from("investment_flows")
      .delete()
      .in("investment_id", ids)
      .eq("inferred", false);
    const flows = movements.flatMap((move) => {
      const sign = flowSign(move.type);
      return sign === 0
        ? []
        : [
            {
              investment_id: move.investment_id,
              user_id: userId,
              date: move.date,
              amount_cents: Math.abs(move.amount_cents) * sign,
              inferred: false,
            },
          ];
    });
    if (flows.length > 0) {
      await supabaseAdmin.from("investment_flows").insert(flows);
    }
  }
}

// Fotografia do dia da carteira inteira do usuário (base de 1D/1M/6M/12M).
export async function savePortfolioSnapshot(userId: string): Promise<void> {
  const today = todayInSaoPaulo();
  const { data: investments } = await supabaseAdmin
    .from("investments")
    .select("gross_cents, net_cents, type, item_id")
    .eq("user_id", userId)
    .eq("status", "ACTIVE");
  const { data: blocked } = await supabaseAdmin
    .from("pluggy_items")
    .select("id")
    .eq("user_id", userId)
    .eq("identity_match", "mismatch");
  const blockedIds = new Set((blocked ?? []).map((row) => row.id));
  const counted = (investments ?? []).filter((inv) => !blockedIds.has(inv.item_id));
  const byType: Record<string, number> = {};
  for (const inv of counted) {
    const type = inv.type ?? "OTHER";
    byType[type] = (byType[type] ?? 0) + inv.gross_cents;
  }
  const { data: flows } = await supabaseAdmin
    .from("investment_flows")
    .select("amount_cents")
    .eq("user_id", userId)
    .eq("date", today);
  await supabaseAdmin.from("portfolio_snapshots").upsert({
    user_id: userId,
    date: today,
    gross_cents: counted.reduce((sum, inv) => sum + inv.gross_cents, 0),
    net_cents: counted.reduce((sum, inv) => sum + (inv.net_cents ?? inv.gross_cents), 0),
    flows_cents: (flows ?? []).reduce((sum, flow) => sum + flow.amount_cents, 0),
    by_type: byType,
  });
}

async function removeLocalItem(itemId: string): Promise<void> {
  const { data } = await supabaseAdmin
    .from("pluggy_items")
    .select("user_id")
    .eq("id", itemId)
    .maybeSingle();
  await supabaseAdmin.from("pluggy_items").delete().eq("id", itemId);
  if (data !== null) {
    await supabaseAdmin.rpc("refresh_spend_daily", {
      target_user: data.user_id,
      from_date: addDays(todayInSaoPaulo(), -FIRST_DAYS),
    });
    await savePortfolioSnapshot(data.user_id);
  }
}

export async function dropItem(itemId: string): Promise<void> {
  await removeLocalItem(itemId);
}

export async function deleteTransactions(ids: ReadonlyArray<string>): Promise<void> {
  if (ids.length === 0) {
    return;
  }
  const { data } = await supabaseAdmin
    .from("transactions")
    .select("user_id, local_date")
    .in("id", [...ids]);
  await supabaseAdmin
    .from("transactions")
    .delete()
    .in("id", [...ids]);
  const first = (data ?? []).map((row) => row.local_date).toSorted()[0];
  const userId = data?.[0]?.user_id;
  if (first !== undefined && userId !== undefined) {
    await supabaseAdmin.rpc("refresh_spend_daily", { target_user: userId, from_date: first });
  }
}

// expectedUserId: quem pediu (no app); null quando vem do webhook ou do job.
export async function syncItem(
  itemId: string,
  trigger: SyncTrigger,
  expectedUserId: string | null,
): Promise<SyncResult> {
  const item = await fetchItem(itemId);
  if (item === null) {
    await removeLocalItem(itemId);
    return { status: "removed", accounts: 0, transactions: 0 };
  }
  const owner = item.clientUserId ?? null;
  if (owner === null || (expectedUserId !== null && owner !== expectedUserId)) {
    return { status: "refused", accounts: 0, transactions: 0 };
  }
  const { data: before } = await supabaseAdmin
    .from("pluggy_items")
    .select("last_updated_at, identity_match")
    .eq("id", itemId)
    .maybeSingle();
  await saveItem(item, owner);
  if (!READY.has(item.status)) {
    return { status: "pending", accounts: 0, transactions: 0 };
  }

  const { data: run } = await supabaseAdmin
    .from("sync_runs")
    .insert({ item_id: itemId, trigger })
    .select("id")
    .single();
  const finish = async (
    result: string,
    products: Record<string, number>,
    error: string | null,
  ): Promise<void> => {
    if (run !== null) {
      await supabaseAdmin
        .from("sync_runs")
        .update({ finished_at: new Date().toISOString(), result, products_synced: products, error })
        .eq("id", run.id);
    }
  };

  try {
    // Débito técnico (docs/debito-tecnico.md): a trava de CPF diferente fica desligada até
    // PRUMO_CHECK_BANK_CPF=true. Desligada, identity_match fica vazio e o banco conta em tudo.
    const checkCpf = process.env["PRUMO_CHECK_BANK_CPF"] === "true";
    if (
      checkCpf &&
      (before === null || before.identity_match === null || before.identity_match === "unavailable")
    ) {
      await checkIdentity(itemId, owner);
    }
    const today = todayInSaoPaulo();
    const firstLoad = before === null || before.last_updated_at === null;
    const from = addDays(today, -(firstLoad ? FIRST_DAYS : UPDATE_DAYS));
    const accounts = await fetchAccounts(itemId);
    await saveAccounts(itemId, owner, accounts);
    const rules = await readRules(owner);
    const counts = await Promise.all(
      accounts.map(async (account) => {
        const count = await saveTransactions(
          itemId,
          owner,
          account,
          await fetchTransactions(account.id, from),
          rules,
        );
        if (account.type === "CREDIT") {
          await saveBills(owner, account);
        }
        return count;
      }),
    );
    const saved = counts.reduce((sum, count) => sum + count, 0);
    let investments = 0;
    try {
      const list = await fetchInvestments(itemId);
      investments = list.length;
      await saveInvestments(itemId, owner, list);
    } catch {
      investments = -1;
    }
    await supabaseAdmin.rpc("refresh_spend_daily", { target_user: owner, from_date: from });
    await savePortfolioSnapshot(owner);
    await finish("ok", { accounts: accounts.length, transactions: saved, investments }, null);
    return { status: "synced", accounts: accounts.length, transactions: saved };
  } catch (error) {
    await finish("erro", {}, error instanceof Error ? error.message : "erro");
    throw error;
  }
}

// Valor na moeda da conta: compras em dólar vêm com amount em USD e o valor em reais à parte.
function amountInAccount(
  tx: Pick<PluggyTransaction, "amount" | "currencyCode" | "amountInAccountCurrency">,
  accountCurrency: string,
): number {
  const foreign =
    tx.currencyCode !== null &&
    tx.currencyCode !== undefined &&
    tx.currencyCode !== accountCurrency;
  if (!foreign || tx.amountInAccountCurrency === null || tx.amountInAccountCurrency === undefined) {
    return tx.amount;
  }
  return Math.sign(tx.amount) * Math.abs(tx.amountInAccountCurrency);
}
