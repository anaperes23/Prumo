import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OTHER_BANK } from "@/lib/finance/banks";
import type { LinkedAccount } from "@/lib/finance/pluggy";
import { accountFacts, accountKind, accountLabel, HISTORY_DAYS, linkedLines } from "@/lib/finance/pluggy";
import type { StatementKind } from "@/lib/finance/statements";
import { cleanFacts, matchBank } from "@/lib/finance/statements";
import { toIsoDate } from "@/lib/format";
import { sendPanelEvent } from "@/lib/panel-events.server";

const API_URL = "https://api.pluggy.ai";
const TIMEOUT_MS = 15_000;
const NOT_FOUND = 404;
const FIRST_FAILURE = 400;
const DAY_MS = 86_400_000;
const DAY_LENGTH = 10;

const keySchema = z.object({ apiKey: z.string().min(1) });
const tokenSchema = z.object({ accessToken: z.string().min(1) });
const itemSchema = z.object({ id: z.string(), clientUserId: z.string().nullish(), status: z.string().nullish(), executionStatus: z.string().nullish(), connector: z.object({ name: z.string() }) });
const accountsSchema = z.object({ results: z.array(z.object({ id: z.string(), type: z.string(), subtype: z.string().nullish(), name: z.string().nullish(), marketingName: z.string().nullish(), number: z.string().nullish(), balance: z.number().nullish(), creditData: z.object({ creditLimit: z.number().nullish(), balanceDueDate: z.string().nullish() }).nullish() })) });
const movementsSchema = z.object({ results: z.array(z.object({ id: z.string(), date: z.string(), description: z.string().nullish(), amount: z.number(), type: z.string(), status: z.string().nullish(), category: z.string().nullish() })) });

interface Reply { readonly status: number; readonly text: string; }
interface Call { readonly method: "GET" | "POST" | "DELETE"; readonly path: string; readonly key: string | null; readonly body: string | null; }

async function call(input: Call): Promise<Reply> {
  const headers = new Headers({ accept: "application/json" });
  if (input.key !== null) headers.set("x-api-key", input.key);
  if (input.body !== null) headers.set("content-type", "application/json");
  const response = await fetch(`${API_URL}${input.path}`, { method: input.method, headers, body: input.body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  return { status: response.status, text: await response.text() };
}

function accept<Output>(reply: Reply, what: string, schema: z.ZodType<Output>): Output {
  if (reply.status >= FIRST_FAILURE) throw new Error(`A Pluggy respondeu ${String(reply.status)} ao ${what}.`);
  return schema.parse(JSON.parse(reply.text));
}

export function isBankLinkReady(): boolean {
  const id = process.env["PLUGGY_CLIENT_ID"] ?? "";
  const secret = process.env["PLUGGY_CLIENT_SECRET"] ?? "";
  return id !== "" && secret !== "";
}

async function apiKey(): Promise<string> {
  if (!isBankLinkReady()) throw new Error("As chaves da Pluggy não estão configuradas.");
  const reply = await call({ method: "POST", path: "/auth", key: null, body: JSON.stringify({ clientId: process.env["PLUGGY_CLIENT_ID"], clientSecret: process.env["PLUGGY_CLIENT_SECRET"] }) });
  return accept(reply, "entrar", keySchema).apiKey;
}

export async function createConnectToken(userId: string): Promise<string> {
  const key = await apiKey();
  const reply = await call({ method: "POST", path: "/connect_token", key, body: JSON.stringify({ options: { clientUserId: userId, avoidDuplicates: true } }) });
  return accept(reply, "criar o token de conexão", tokenSchema).accessToken;
}

interface Item { readonly userId: string | null; readonly bankCode: string; }

async function readItem(key: string, itemId: string): Promise<Item | null> {
  const reply = await call({ method: "GET", path: `/items/${encodeURIComponent(itemId)}`, key, body: null });
  if (reply.status === NOT_FOUND) return null;
  const item = accept(reply, "ler a conexão", itemSchema);
  return { userId: item.clientUserId ?? null, bankCode: matchBank(item.connector.name) ?? OTHER_BANK };
}

async function readAccounts(key: string, itemId: string): Promise<Array<LinkedAccount>> {
  const reply = await call({ method: "GET", path: `/accounts?itemId=${encodeURIComponent(itemId)}`, key, body: null });
  return accept(reply, "ler as contas", accountsSchema).results.map((account) => ({
    id: account.id, type: account.subtype ?? account.type, name: account.name ?? null, marketingName: account.marketingName ?? null,
    number: account.number ?? null, balance: account.balance ?? null,
    creditLimit: account.creditData?.creditLimit ?? null, dueDate: account.creditData?.balanceDueDate ?? null,
  }));
}

async function readInvestments(key: string, itemId: string): Promise<Array<{ id: string; name: string; type: string; balance: number | null; amountOriginal: number | null }>> {
  const reply = await call({ method: "GET", path: `/investments?itemId=${encodeURIComponent(itemId)}`, key, body: null });
  if (reply.status >= FIRST_FAILURE) { console.log("[pluggy] investments status", reply.status); return []; }
  const parsed = z.object({ results: z.array(z.object({ id: z.string(), name: z.string().nullish(), type: z.string(), balance: z.number().nullish(), amountOriginal: z.number().nullish() })) }).parse(JSON.parse(reply.text));
  return parsed.results.map((inv) => ({ id: inv.id, name: inv.name ?? "Investimento", type: inv.type, balance: inv.balance ?? null, amountOriginal: inv.amountOriginal ?? null }));
}

interface AccountSync { readonly key: string; readonly itemId: string; readonly userId: string; readonly bankCode: string; readonly account: LinkedAccount; readonly kind: StatementKind; readonly today: string; }

async function saveToNewTables(input: AccountSync, movements: Array<{ id: string; date: string; description: string | null; amount: number; type: string; status: string | null; category: string | null }>): Promise<void> {
  const item = await supabaseAdmin.from("pluggy_items").upsert({ user_id: input.userId, pluggy_item_id: input.itemId, status: "synced" }, { onConflict: "pluggy_item_id" }).select("id").single();
  if (item.error) { console.log("[pluggy] item error", item.error); return; }
  const acc = await supabaseAdmin.from("accounts").upsert({ user_id: input.userId, item_id: item.data.id, pluggy_account_id: input.account.id, type: input.account.type, name: input.account.name, number: input.account.number, balance_cents: Math.round((input.account.balance ?? 0) * 100), credit_limit_cents: input.account.creditLimit ? Math.round(input.account.creditLimit * 100) : null, due_date: input.account.dueDate }, { onConflict: "pluggy_account_id" }).select("id").single();
  if (acc.error) { console.log("[pluggy] account error", acc.error); return; }
  if (movements.length > 0) {
    await supabaseAdmin.from("transactions").upsert(movements.map((m) => ({ user_id: input.userId, account_id: acc.data.id, pluggy_transaction_id: m.id, date: m.date.slice(0, 10), description: m.description, amount_cents: Math.round(m.amount * 100), type: m.type, status: m.status, category: m.category })), { onConflict: "pluggy_transaction_id" });
  }
}

async function saveAccountOnly(input: AccountSync): Promise<number> {
  const facts = cleanFacts(accountFacts(input.account, input.today), input.kind, input.today);
  const known = await supabaseAdmin.from("statement_uploads").select("id").eq("user_id", input.userId).eq("pluggy_account_id", input.account.id).maybeSingle();
  if (known.error !== null) throw new Error(known.error.message);
  const saved = await supabaseAdmin.from("statement_uploads").upsert({ user_id: input.userId, bank_code: input.bankCode, kind: input.kind, file_name: accountLabel(input.account, input.kind), pluggy_item_id: input.itemId, pluggy_account_id: input.account.id, closing_balance: facts.closingBalance, balance_date: facts.balanceDate, invoice_total: facts.invoiceTotal, due_date: facts.dueDate, card_limit: facts.cardLimit, card_name: facts.cardName, card_last_digits: facts.cardLastDigits }, { onConflict: "user_id,pluggy_account_id" }).select("id").single();
  if (saved.error !== null) throw new Error(saved.error.message);
  if (known.data === null) { await sendPanelEvent({ type: "statement.added", userId: input.userId, bankCode: input.bankCode, fileKind: input.kind }); }
  await saveToNewTables(input, []);
  return 0;
}

async function syncAccount(input: AccountSync): Promise<number> {
  console.log("[pluggy] syncAccount start", input.account.id, input.kind);
  const from = new Date(Date.now() - HISTORY_DAYS * DAY_MS).toISOString().slice(0, DAY_LENGTH);
  const reply = await call({ method: "GET", path: `/v2/transactions?accountId=${encodeURIComponent(input.account.id)}&dateFrom=${from}`, key: input.key, body: null });
  console.log("[pluggy] transactions status", reply.status);
  if (reply.status === 410 || reply.status === 404) { console.log("[pluggy] no transactions, saving account only"); return saveAccountOnly(input); }
  const movements = accept(reply, "ler os lançamentos", movementsSchema).results.map((movement) => ({ id: movement.id, date: movement.date, description: movement.description ?? null, amount: movement.amount, type: movement.type, status: movement.status ?? null, category: movement.category ?? null }));
  const lines = linkedLines(movements, input.kind, input.today);
  const facts = cleanFacts(accountFacts(input.account, input.today), input.kind, input.today);
  console.log("[pluggy] lines", lines.length);
  await saveToNewTables(input, movements);
  const known = await supabaseAdmin.from("statement_uploads").select("id").eq("user_id", input.userId).eq("pluggy_account_id", input.account.id).maybeSingle();
  if (known.error !== null) { console.log("[pluggy] known error", known.error); throw new Error(known.error.message); }
  const saved = await supabaseAdmin.from("statement_uploads").upsert({ user_id: input.userId, bank_code: input.bankCode, kind: input.kind, file_name: accountLabel(input.account, input.kind), pluggy_item_id: input.itemId, pluggy_account_id: input.account.id, closing_balance: facts.closingBalance, balance_date: facts.balanceDate, invoice_total: facts.invoiceTotal, due_date: facts.dueDate, card_limit: facts.cardLimit, card_name: facts.cardName, card_last_digits: facts.cardLastDigits }, { onConflict: "user_id,pluggy_account_id" }).select("id").single();
  if (saved.error !== null) { console.log("[pluggy] upsert error", saved.error); throw new Error(saved.error.message); }
  console.log("[pluggy] upsert ok", saved.data.id);
  const uploadId = saved.data.id;
  if (lines.length > 0) {
    const entries = await supabaseAdmin.from("statement_entries").upsert(lines.map((line) => ({ user_id: input.userId, upload_id: uploadId, bank_code: input.bankCode, entry_date: line.date, description: line.description, merchant: line.merchant, category: line.category, amount: line.amount, kind: line.kind, method: line.method, pluggy_transaction_id: line.transactionId })), { onConflict: "upload_id,pluggy_transaction_id" });
    if (entries.error !== null) { console.log("[pluggy] entries error", entries.error); throw new Error(entries.error.message); }
    const oldest = lines.at(-1)?.date ?? from;
    await supabaseAdmin.from("statement_entries").delete().eq("upload_id", uploadId).lt("entry_date", oldest);
  }
  if (known.data === null) { await sendPanelEvent({ type: "statement.added", userId: input.userId, bankCode: input.bankCode, fileKind: input.kind }); }
  console.log("[pluggy] syncAccount done", lines.length);
  return lines.length;
}

export interface BankSync { readonly status: "synced" | "missing" | "refused"; readonly accounts: number; readonly entries: number; }
const NOT_SYNCED = { accounts: 0, entries: 0 };

async function isAccountHolder(userId: string): Promise<boolean> {
  if (!z.uuid().safeParse(userId).success) return false;
  const { data, error } = await supabaseAdmin.from("profiles").select("id").eq("id", userId).maybeSingle();
  return error === null && data !== null;
}

export async function syncItem(itemId: string, expectedUserId: string | null): Promise<BankSync> {
  const key = await apiKey();
  let item: Item | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const reply = await call({ method: "GET", path: `/items/${encodeURIComponent(itemId)}`, key, body: null });
    if (reply.status === NOT_FOUND) { console.log("[pluggy] item missing", itemId); return { status: "missing", ...NOT_SYNCED }; }
    const parsed = accept(reply, "ler a conexão", itemSchema);
    item = { userId: parsed.clientUserId ?? null, bankCode: matchBank(parsed.connector.name) ?? OTHER_BANK };
    const ready = parsed.status === "UPDATED" && (parsed.executionStatus === "SUCCESS" || parsed.executionStatus === "PARTIAL_SUCCESS");
    if (ready) break;
    if (attempt < 7) await new Promise((r) => setTimeout(r, 2000));
  }
  if (item === null) { console.log("[pluggy] item null"); return { status: "missing", ...NOT_SYNCED }; }
  const { userId } = item;
  const allowed = userId !== null && (expectedUserId === null ? await isAccountHolder(userId) : userId === expectedUserId);
  if (userId === null || !allowed) { console.log("[pluggy] refused", { itemId, userId, expectedUserId }); return { status: "refused", ...NOT_SYNCED }; }
  const today = toIsoDate(new Date());
  let accounts: Array<LinkedAccount> = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    accounts = await readAccounts(key, itemId);
    console.log("[pluggy] accounts attempt", attempt, accounts.length, accounts.map((a) => a.type));
    if (accounts.length > 0) break;
    if (attempt < 2) await new Promise((r) => setTimeout(r, 1500));
  }
  const kept = accounts.flatMap((account) => { const kind = accountKind(account.type); return kind === null ? [] : [{ account, kind }]; });
  console.log("[pluggy] kept", kept.length);
  const investments = await readInvestments(key, itemId);
  console.log("[pluggy] investments", investments.length, investments.map((i) => i.type));
  const counts = await Promise.all(kept.map(({ account, kind }) => syncAccount({ key, itemId, userId, bankCode: item.bankCode, account, kind, today })));
  console.log("[pluggy] result", { accounts: counts.length, entries: counts.reduce((s, c) => s + c, 0) });
  return { status: "synced", accounts: counts.length, entries: counts.reduce((s, c) => s + c, 0) };
}

async function forget(itemId: string, userId: string | null): Promise<number> {
  const found = supabaseAdmin.from("statement_uploads").select("id, user_id, bank_code, kind").eq("pluggy_item_id", itemId);
  const { data, error } = await (userId === null ? found : found.eq("user_id", userId));
  if (error !== null) throw new Error(error.message);
  if (data.length === 0) return 0;
  const removed = await supabaseAdmin.from("statement_uploads").delete().in("id", data.map((row) => row.id));
  if (removed.error !== null) throw new Error(removed.error.message);
  await Promise.all(data.map((row) => sendPanelEvent({ type: "statement.removed", userId: row.user_id, bankCode: row.bank_code, fileKind: row.kind === "fatura" ? "fatura" : "conta" })));
  return data.length;
}

export async function removeItem(itemId: string, userId: string): Promise<boolean> {
  const own = await supabaseAdmin.from("statement_uploads").select("id").eq("pluggy_item_id", itemId).eq("user_id", userId).limit(1);
  if (own.error !== null || own.data.length === 0) return false;
  const key = await apiKey();
  const reply = await call({ method: "DELETE", path: `/items/${encodeURIComponent(itemId)}`, key, body: null });
  if (reply.status !== NOT_FOUND && reply.status >= FIRST_FAILURE) throw new Error(`A Pluggy respondeu ${String(reply.status)} ao desconectar.`);
  await forget(itemId, userId);
  return true;
}

export async function dropDeletedItem(itemId: string): Promise<number> {
  const key = await apiKey();
  const item = await readItem(key, itemId);
  return item === null ? forget(itemId, null) : 0;
}

export async function closeUserItems(userId: string): Promise<void> {
  try {
    const { data } = await supabaseAdmin.from("statement_uploads").select("pluggy_item_id").eq("user_id", userId).not("pluggy_item_id", "is", null);
    const ids = [...new Set((data ?? []).flatMap((row) => row.pluggy_item_id ?? []))];
    if (ids.length === 0 || !isBankLinkReady()) return;
    const key = await apiKey();
    await Promise.all(ids.map((id) => call({ method: "DELETE", path: `/items/${encodeURIComponent(id)}`, key, body: null })));
  } catch { /* ignore */ }
}
