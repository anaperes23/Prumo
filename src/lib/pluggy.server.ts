// Everything that talks to Pluggy, the bank connection service. The keys never leave the server.
// A connected account is saved in the same tables as a sent file, so the rest of the app reads it
// without knowing where it came from.
import { z } from "zod";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { OTHER_BANK } from "@/lib/finance/banks";
import type { LinkedAccount } from "@/lib/finance/pluggy";
import {
  accountFacts,
  accountKind,
  accountLabel,
  HISTORY_DAYS,
  linkedLines,
} from "@/lib/finance/pluggy";
import type { StatementKind } from "@/lib/finance/statements";
import { cleanFacts, matchBank } from "@/lib/finance/statements";
import { toIsoDate } from "@/lib/format";
import { sendPanelEvent } from "@/lib/panel-events.server";

const API_URL = "https://api.pluggy.ai";
const TIMEOUT_MS = 15_000;
const PAGE_SIZE = 500;
const NOT_FOUND = 404;
const FIRST_FAILURE = 400;
const DAY_MS = 86_400_000;
const DAY_LENGTH = 10;

const keySchema = z.object({ apiKey: z.string().min(1) });
const tokenSchema = z.object({ accessToken: z.string().min(1) });
const itemSchema = z.object({
  id: z.string(),
  clientUserId: z.string().nullish(),
  connector: z.object({ name: z.string() }),
});
const accountsSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      type: z.string(),
      name: z.string().nullish(),
      marketingName: z.string().nullish(),
      number: z.string().nullish(),
      balance: z.number().nullish(),
      creditData: z
        .object({ creditLimit: z.number().nullish(), balanceDueDate: z.string().nullish() })
        .nullish(),
    }),
  ),
});
const movementsSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      date: z.string(),
      description: z.string().nullish(),
      amount: z.number(),
      type: z.string(),
      status: z.string().nullish(),
      category: z.string().nullish(),
    }),
  ),
});

interface Reply {
  readonly status: number;
  readonly text: string;
}

interface Call {
  readonly method: "GET" | "POST" | "DELETE";
  readonly path: string;
  readonly key: string | null;
  readonly body: string | null;
}

async function call(input: Call): Promise<Reply> {
  const headers = new Headers({ accept: "application/json" });
  if (input.key !== null) {
    headers.set("x-api-key", input.key);
  }
  if (input.body !== null) {
    headers.set("content-type", "application/json");
  }
  const response = await fetch(`${API_URL}${input.path}`, {
    method: input.method,
    headers,
    body: input.body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: response.status, text: await response.text() };
}

// Stops on a failure and reads the answer in the shape the app expects. The message carries
// only the status: what Pluggy wrote back stays out of errors and logs.
function accept<Output>(reply: Reply, what: string, schema: z.ZodType<Output>): Output {
  if (reply.status >= FIRST_FAILURE) {
    throw new Error(`A Pluggy respondeu ${String(reply.status)} ao ${what}.`);
  }
  return schema.parse(JSON.parse(reply.text));
}

// True when both keys of the Pluggy account are saved in the project.
export function isBankLinkReady(): boolean {
  const id = process.env["PLUGGY_CLIENT_ID"] ?? "";
  const secret = process.env["PLUGGY_CLIENT_SECRET"] ?? "";
  return id !== "" && secret !== "";
}

// Pluggy trades the two keys for a short-lived one that every other call carries.
async function apiKey(): Promise<string> {
  if (!isBankLinkReady()) {
    throw new Error("As chaves da Pluggy não estão configuradas.");
  }
  const reply = await call({
    method: "POST",
    path: "/auth",
    key: null,
    body: JSON.stringify({
      clientId: process.env["PLUGGY_CLIENT_ID"],
      clientSecret: process.env["PLUGGY_CLIENT_SECRET"],
    }),
  });
  return accept(reply, "entrar", keySchema).apiKey;
}

// The token that opens the connection window for one signed-in person. It is tied to the account,
// so the bank connected with it can only ever belong to that account.
export async function createConnectToken(userId: string): Promise<string> {
  const key = await apiKey();
  const reply = await call({
    method: "POST",
    path: "/connect_token",
    key,
    body: JSON.stringify({ options: { clientUserId: userId, avoidDuplicates: true } }),
  });
  return accept(reply, "criar o token de conexão", tokenSchema).accessToken;
}

interface Item {
  readonly userId: string | null;
  readonly bankCode: string;
}

async function readItem(key: string, itemId: string): Promise<Item | null> {
  const reply = await call({
    method: "GET",
    path: `/items/${encodeURIComponent(itemId)}`,
    key,
    body: null,
  });
  if (reply.status === NOT_FOUND) {
    return null;
  }
  const item = accept(reply, "ler a conexão", itemSchema);
  return {
    userId: item.clientUserId ?? null,
    bankCode: matchBank(item.connector.name) ?? OTHER_BANK,
  };
}

async function readAccounts(key: string, itemId: string): Promise<Array<LinkedAccount>> {
  const reply = await call({
    method: "GET",
    path: `/accounts?itemId=${encodeURIComponent(itemId)}`,
    key,
    body: null,
  });
  return accept(reply, "ler as contas", accountsSchema).results.map((account) => ({
    id: account.id,
    type: account.type,
    name: account.name ?? null,
    marketingName: account.marketingName ?? null,
    number: account.number ?? null,
    balance: account.balance ?? null,
    creditLimit: account.creditData?.creditLimit ?? null,
    dueDate: account.creditData?.balanceDueDate ?? null,
  }));
}

interface AccountSync {
  readonly key: string;
  readonly itemId: string;
  readonly userId: string;
  readonly bankCode: string;
  readonly account: LinkedAccount;
  readonly kind: StatementKind;
  readonly today: string;
}

// Saves one account or card: its facts, then its movements. Running it again updates the same
// rows, so a notice that arrives twice never doubles a movement.
async function syncAccount(input: AccountSync): Promise<number> {
  const from = new Date(Date.now() - HISTORY_DAYS * DAY_MS).toISOString().slice(0, DAY_LENGTH);
  const reply = await call({
    method: "GET",
    path: `/transactions?accountId=${encodeURIComponent(input.account.id)}&from=${from}&pageSize=${String(PAGE_SIZE)}`,
    key: input.key,
    body: null,
  });
  const movements = accept(reply, "ler os lançamentos", movementsSchema).results.map((movement) => ({
    id: movement.id,
    date: movement.date,
    description: movement.description ?? null,
    amount: movement.amount,
    type: movement.type,
    status: movement.status ?? null,
    category: movement.category ?? null,
  }));
  const lines = linkedLines(movements, input.kind, input.today);
  const facts = cleanFacts(accountFacts(input.account, input.today), input.kind, input.today);

  const known = await supabaseAdmin
    .from("statement_uploads")
    .select("id")
    .eq("user_id", input.userId)
    .eq("pluggy_account_id", input.account.id)
    .maybeSingle();
  if (known.error !== null) {
    throw new Error(known.error.message);
  }
  const saved = await supabaseAdmin
    .from("statement_uploads")
    .upsert(
      {
        user_id: input.userId,
        bank_code: input.bankCode,
        kind: input.kind,
        file_name: accountLabel(input.account, input.kind),
        pluggy_item_id: input.itemId,
        pluggy_account_id: input.account.id,
        closing_balance: facts.closingBalance,
        balance_date: facts.balanceDate,
        invoice_total: facts.invoiceTotal,
        due_date: facts.dueDate,
        card_limit: facts.cardLimit,
        card_name: facts.cardName,
        card_last_digits: facts.cardLastDigits,
      },
      { onConflict: "user_id,pluggy_account_id" },
    )
    .select("id")
    .single();
  if (saved.error !== null) {
    throw new Error(saved.error.message);
  }
  const uploadId = saved.data.id;
  if (lines.length > 0) {
    const entries = await supabaseAdmin.from("statement_entries").upsert(
      lines.map((line) => ({
        user_id: input.userId,
        upload_id: uploadId,
        bank_code: input.bankCode,
        entry_date: line.date,
        description: line.description,
        merchant: line.merchant,
        category: line.category,
        amount: line.amount,
        kind: line.kind,
        method: line.method,
        pluggy_transaction_id: line.transactionId,
      })),
      { onConflict: "upload_id,pluggy_transaction_id" },
    );
    if (entries.error !== null) {
      throw new Error(entries.error.message);
    }
    // What is older than the window read now leaves, so a connection never grows without end.
    const oldest = lines.at(-1)?.date ?? from;
    await supabaseAdmin
      .from("statement_entries")
      .delete()
      .eq("upload_id", uploadId)
      .lt("entry_date", oldest);
  }
  if (known.data === null) {
    await sendPanelEvent({
      type: "statement.added",
      userId: input.userId,
      bankCode: input.bankCode,
      fileKind: input.kind,
    });
  }
  return lines.length;
}

export interface BankSync {
  // "missing": Pluggy has no such connection. "refused": it belongs to nobody in this app, or
  // to someone other than the person asking.
  readonly status: "synced" | "missing" | "refused";
  readonly accounts: number;
  readonly entries: number;
}

const NOT_SYNCED = { accounts: 0, entries: 0 };

async function isAccountHolder(userId: string): Promise<boolean> {
  if (!z.uuid().safeParse(userId).success) {
    return false;
  }
  const { data, error } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("id", userId)
    .maybeSingle();
  return error === null && data !== null;
}

// Brings a connection's accounts, cards and movements into the account that made it. The owner is
// always the one Pluggy recorded when the connection window was opened, never one sent by a caller;
// `expectedUserId` is the signed-in person when there is one, and must be that same owner.
export async function syncItem(itemId: string, expectedUserId: string | null): Promise<BankSync> {
  const key = await apiKey();
  const item = await readItem(key, itemId);
  if (item === null) {
    return { status: "missing", ...NOT_SYNCED };
  }
  const { userId } = item;
  const allowed =
    userId !== null &&
    (expectedUserId === null ? await isAccountHolder(userId) : userId === expectedUserId);
  if (userId === null || !allowed) {
    return { status: "refused", ...NOT_SYNCED };
  }
  const today = toIsoDate(new Date());
  const accounts = await readAccounts(key, itemId);
  const kept = accounts.flatMap((account) => {
    const kind = accountKind(account.type);
    return kind === null ? [] : [{ account, kind }];
  });
  const counts = await Promise.all(
    kept.map(({ account, kind }) =>
      syncAccount({ key, itemId, userId, bankCode: item.bankCode, account, kind, today }),
    ),
  );
  return {
    status: "synced",
    accounts: counts.length,
    entries: counts.reduce((sum, count) => sum + count, 0),
  };
}

async function forget(itemId: string, userId: string | null): Promise<number> {
  const found = supabaseAdmin
    .from("statement_uploads")
    .select("id, user_id, bank_code, kind")
    .eq("pluggy_item_id", itemId);
  const { data, error } = await (userId === null ? found : found.eq("user_id", userId));
  if (error !== null) {
    throw new Error(error.message);
  }
  if (data.length === 0) {
    return 0;
  }
  const removed = await supabaseAdmin
    .from("statement_uploads")
    .delete()
    .in(
      "id",
      data.map((row) => row.id),
    );
  if (removed.error !== null) {
    throw new Error(removed.error.message);
  }
  await Promise.all(
    data.map((row) =>
      sendPanelEvent({
        type: "statement.removed",
        userId: row.user_id,
        bankCode: row.bank_code,
        fileKind: row.kind === "fatura" ? "fatura" : "conta",
      }),
    ),
  );
  return data.length;
}

// The person disconnects a bank: Pluggy stops reading it and its accounts leave the app.
// Only a connection saved in the person's own account can be removed.
export async function removeItem(itemId: string, userId: string): Promise<boolean> {
  const own = await supabaseAdmin
    .from("statement_uploads")
    .select("id")
    .eq("pluggy_item_id", itemId)
    .eq("user_id", userId)
    .limit(1);
  if (own.error !== null || own.data.length === 0) {
    return false;
  }
  const key = await apiKey();
  const reply = await call({
    method: "DELETE",
    path: `/items/${encodeURIComponent(itemId)}`,
    key,
    body: null,
  });
  if (reply.status !== NOT_FOUND && reply.status >= FIRST_FAILURE) {
    throw new Error(`A Pluggy respondeu ${String(reply.status)} ao desconectar.`);
  }
  await forget(itemId, userId);
  return true;
}

// Pluggy says a connection was deleted on its side. It is only believed after Pluggy itself
// confirms the connection is gone.
export async function dropDeletedItem(itemId: string): Promise<number> {
  const key = await apiKey();
  const item = await readItem(key, itemId);
  return item === null ? forget(itemId, null) : 0;
}

// When an account is deleted, its connections are closed at Pluggy too. Never throws: the
// deletion of the account must not stop because Pluggy is away.
export async function closeUserItems(userId: string): Promise<void> {
  try {
    const { data } = await supabaseAdmin
      .from("statement_uploads")
      .select("pluggy_item_id")
      .eq("user_id", userId)
      .not("pluggy_item_id", "is", null);
    const ids = [...new Set((data ?? []).flatMap((row) => row.pluggy_item_id ?? []))];
    if (ids.length === 0 || !isBankLinkReady()) {
      return;
    }
    const key = await apiKey();
    await Promise.all(
      ids.map((id) =>
        call({ method: "DELETE", path: `/items/${encodeURIComponent(id)}`, key, body: null }),
      ),
    );
  } catch {
    // Nothing to do: the account is deleted anyway.
  }
}
