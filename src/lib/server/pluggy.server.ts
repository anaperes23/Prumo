// Cliente da Pluggy. As chaves nunca saem do servidor; o app só fala com a Pluggy por aqui.
// Ambiente de teste (sandbox) até o go-live: as mesmas rotas servem os dois.
import { z } from "zod";

const API_URL = "https://api.pluggy.ai";
const TIMEOUT_MS = 20_000;
const FIRST_FAILURE = 400;
const NOT_FOUND = 404;
// A chave da Pluggy vale 2 horas; renovamos antes.
const KEY_LIFETIME_MS = 90 * 60 * 1000;

const keySchema = z.object({ apiKey: z.string().min(1) });
const tokenSchema = z.object({ accessToken: z.string().min(1) });

const productDetail = z
  .object({ isUpdated: z.boolean().nullish(), warnings: z.array(z.unknown()).nullish() })
  .nullish();

export const itemSchema = z.object({
  id: z.string(),
  clientUserId: z.string().nullish(),
  status: z.string(),
  executionStatus: z.string().nullish(),
  lastUpdatedAt: z.string().nullish(),
  nextAutoSyncAt: z.string().nullish(),
  consentExpiresAt: z.string().nullish(),
  statusDetail: z
    .object({
      accounts: productDetail,
      creditCards: productDetail,
      transactions: productDetail,
      investments: productDetail,
      identity: productDetail,
    })
    .nullish(),
  connector: z.object({
    id: z.number(),
    name: z.string(),
    imageUrl: z.string().nullish(),
    primaryColor: z.string().nullish(),
    isOpenFinance: z.boolean().nullish(),
  }),
});
export type PluggyItem = z.infer<typeof itemSchema>;

const accountSchema = z.object({
  id: z.string(),
  type: z.string(),
  subtype: z.string().nullish(),
  name: z.string().nullish(),
  marketingName: z.string().nullish(),
  number: z.string().nullish(),
  balance: z.number().nullish(),
  currencyCode: z.string().nullish(),
  owner: z.string().nullish(),
  taxNumber: z.string().nullish(),
  creditData: z
    .object({
      level: z.string().nullish(),
      brand: z.string().nullish(),
      balanceDueDate: z.string().nullish(),
      minimumPayment: z.number().nullish(),
      creditLimit: z.number().nullish(),
      availableCreditLimit: z.number().nullish(),
    })
    .nullish(),
});
export type PluggyAccount = z.infer<typeof accountSchema>;

const transactionSchema = z.object({
  id: z.string(),
  description: z.string().nullish(),
  descriptionRaw: z.string().nullish(),
  amount: z.number(),
  // Compra em moeda estrangeira: amount vem na moeda da compra (ex.: USD 25) e
  // amountInAccountCurrency no valor em reais que vai para a fatura.
  currencyCode: z.string().nullish(),
  amountInAccountCurrency: z.number().nullish(),
  date: z.string(),
  type: z.string(),
  status: z.string().nullish(),
  category: z.string().nullish(),
  categoryId: z.string().nullish(),
  merchant: z
    .object({
      name: z.string().nullish(),
      businessName: z.string().nullish(),
      cnpj: z.string().nullish(),
    })
    .nullish(),
  paymentData: z
    .object({
      paymentMethod: z.string().nullish(),
      payer: z
        .object({ documentNumber: z.object({ value: z.string().nullish() }).nullish() })
        .nullish(),
      receiver: z
        .object({ documentNumber: z.object({ value: z.string().nullish() }).nullish() })
        .nullish(),
    })
    .nullish(),
  creditCardMetadata: z
    .object({
      installmentNumber: z.number().nullish(),
      totalInstallments: z.number().nullish(),
      purchaseDate: z.string().nullish(),
      billId: z.string().nullish(),
    })
    .nullish(),
});
export type PluggyTransaction = z.infer<typeof transactionSchema>;

const billSchema = z.object({
  id: z.string(),
  dueDate: z.string(),
  totalAmount: z.number(),
  minimumPaymentAmount: z.number().nullish(),
  financeCharges: z.array(z.unknown()).nullish(),
});
export type PluggyBill = z.infer<typeof billSchema>;

const investmentSchema = z.object({
  id: z.string(),
  name: z.string(),
  code: z.string().nullish(),
  type: z.string().nullish(),
  subtype: z.string().nullish(),
  issuer: z.string().nullish(),
  balance: z.number().nullish(),
  amount: z.number().nullish(),
  amountOriginal: z.number().nullish(),
  rate: z.number().nullish(),
  rateType: z.string().nullish(),
  fixedAnnualRate: z.number().nullish(),
  dueDate: z.string().nullish(),
  status: z.string().nullish(),
  date: z.string().nullish(),
  transactions: z
    .array(
      z.object({
        id: z.string().nullish(),
        type: z.string().nullish(),
        movementType: z.string().nullish(),
        date: z.string(),
        amount: z.number().nullish(),
        value: z.number().nullish(),
        quantity: z.number().nullish(),
      }),
    )
    .nullish(),
});
export type PluggyInvestment = z.infer<typeof investmentSchema>;

const identitySchema = z.object({
  document: z.string().nullish(),
  documentType: z.string().nullish(),
});

function listOf<T extends z.ZodType>(
  schema: T,
): z.ZodObject<{ results: z.ZodArray<T>; totalPages: z.ZodOptional<z.ZodNumber> }> {
  return z.object({ results: z.array(schema), totalPages: z.number().optional() });
}

const cursorSchema = z.object({ results: z.array(transactionSchema), next: z.string().nullish() });

interface Reply {
  readonly status: number;
  readonly text: string;
}

// body já vem em JSON (ou null quando a chamada não tem corpo).
async function call(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  key: string | null,
  body: string | null,
): Promise<Reply> {
  const headers = new Headers({ accept: "application/json" });
  if (key !== null) {
    headers.set("x-api-key", key);
  }
  if (body !== null) {
    headers.set("content-type", "application/json");
  }
  const init: RequestInit = { method, headers, signal: AbortSignal.timeout(TIMEOUT_MS) };
  if (body !== null) {
    init.body = body;
  }
  const response = await fetch(`${API_URL}${path}`, init);
  return { status: response.status, text: await response.text() };
}

// O erro leva só o status: o que a Pluggy respondeu não vai para logs nem para a tela.
export class PluggyError extends Error {
  readonly status: number;
  constructor(status: number, what: string) {
    super(`A Pluggy respondeu ${String(status)} ao ${what}.`);
    this.status = status;
  }
}

function accept<T extends z.ZodType>(reply: Reply, what: string, schema: T): z.infer<T> {
  if (reply.status >= FIRST_FAILURE) {
    throw new PluggyError(reply.status, what);
  }
  return schema.parse(JSON.parse(reply.text));
}

export function isPluggyReady(): boolean {
  return (
    (process.env["PLUGGY_CLIENT_ID"] ?? "") !== "" &&
    (process.env["PLUGGY_CLIENT_SECRET"] ?? "") !== ""
  );
}

let cachedKey: { readonly value: string; readonly until: number } | null = null;

async function apiKey(): Promise<string> {
  if (cachedKey !== null && cachedKey.until > Date.now()) {
    return cachedKey.value;
  }
  if (!isPluggyReady()) {
    throw new Error("As chaves da Pluggy não estão configuradas.");
  }
  const reply = await call(
    "POST",
    "/auth",
    null,
    JSON.stringify({
      clientId: process.env["PLUGGY_CLIENT_ID"],
      clientSecret: process.env["PLUGGY_CLIENT_SECRET"],
    }),
  );
  const value = accept(reply, "entrar", keySchema).apiKey;
  cachedKey = { value, until: Date.now() + KEY_LIFETIME_MS };
  return value;
}

async function get<T extends z.ZodType>(
  path: string,
  what: string,
  schema: T,
): Promise<z.infer<T>> {
  return accept(await call("GET", path, await apiKey(), null), what, schema);
}

interface ConnectOptions {
  clientUserId: string;
  avoidDuplicates: boolean;
  webhookUrl?: string;
}

interface ConnectBody {
  options: ConnectOptions;
  itemId?: string;
}

// No ambiente de teste a Pluggy pode guardar conexões antigas (de antes do banco v2, ou
// criadas no Demo do painel). Conectores sem usuário e senha, como o MeuPluggy, têm sempre
// as "mesmas credenciais", e com avoidDuplicates a Pluggy recusa uma nova (ITEM_USER_ALREADY_EXISTS).
// Por isso a proteção contra duplicadas só fica ligada fora do sandbox.
function avoidDuplicates(): boolean {
  return process.env["VITE_PLUGGY_SANDBOX"] === "false";
}

// Token do widget, preso ao usuário (clientUserId). Com itemId abre a reconexão daquele banco.
export async function createConnectToken(
  userId: string,
  itemId: string | null,
  webhookUrl: string | null,
): Promise<string> {
  const options: ConnectOptions = { clientUserId: userId, avoidDuplicates: avoidDuplicates() };
  if (webhookUrl !== null) {
    options.webhookUrl = webhookUrl;
  }
  const body: ConnectBody = { options };
  if (itemId !== null) {
    body.itemId = itemId;
  }
  const reply = await call("POST", "/connect_token", await apiKey(), JSON.stringify(body));
  return accept(reply, "criar o token de conexão", tokenSchema).accessToken;
}

export async function fetchItem(itemId: string): Promise<PluggyItem | null> {
  const reply = await call("GET", `/items/${encodeURIComponent(itemId)}`, await apiKey(), null);
  if (reply.status === NOT_FOUND) {
    return null;
  }
  return accept(reply, "ler o banco conectado", itemSchema);
}

// Pede uma atualização agora (PATCH vazio). A Pluggy responde por webhook quando terminar.
export async function requestItemUpdate(itemId: string): Promise<void> {
  const reply = await call("PATCH", `/items/${encodeURIComponent(itemId)}`, await apiKey(), "{}");
  if (reply.status >= FIRST_FAILURE) {
    throw new PluggyError(reply.status, "atualizar o banco");
  }
}

export async function deleteItem(itemId: string): Promise<void> {
  const reply = await call("DELETE", `/items/${encodeURIComponent(itemId)}`, await apiKey(), null);
  if (reply.status >= FIRST_FAILURE && reply.status !== NOT_FOUND) {
    throw new PluggyError(reply.status, "desconectar o banco");
  }
}

export async function fetchAccounts(itemId: string): Promise<ReadonlyArray<PluggyAccount>> {
  return (
    await get(
      `/accounts?itemId=${encodeURIComponent(itemId)}`,
      "ler as contas",
      listOf(accountSchema),
    )
  ).results;
}

// Transações pela rota de cursor (/v2/transactions), a partir de uma data.
// Cada página traz o cursor da próxima; segue até acabar.
async function transactionPages(
  path: string,
  collected: ReadonlyArray<PluggyTransaction>,
): Promise<ReadonlyArray<PluggyTransaction>> {
  const page = await get(path, "ler as transações", cursorSchema);
  const all = [...collected, ...page.results];
  if (page.next === null || page.next === undefined || page.next === "") {
    return all;
  }
  return transactionPages(`/v2/transactions${page.next}`, all);
}

export function fetchTransactions(
  accountId: string,
  dateFrom: string,
): Promise<ReadonlyArray<PluggyTransaction>> {
  return transactionPages(
    `/v2/transactions?accountId=${encodeURIComponent(accountId)}&dateFrom=${dateFrom}`,
    [],
  );
}

export async function fetchBills(accountId: string): Promise<ReadonlyArray<PluggyBill>> {
  return (
    await get(
      `/bills?accountId=${encodeURIComponent(accountId)}`,
      "ler as faturas",
      listOf(billSchema),
    )
  ).results;
}

export async function fetchInvestments(itemId: string): Promise<ReadonlyArray<PluggyInvestment>> {
  return (
    await get(
      `/investments?itemId=${encodeURIComponent(itemId)}`,
      "ler os investimentos",
      listOf(investmentSchema),
    )
  ).results;
}

// CPF do titular do banco, para conferir com o CPF do cadastro. Null quando o banco não informa.
export async function fetchIdentityDocument(itemId: string): Promise<string | null> {
  const reply = await call(
    "GET",
    `/identity?itemId=${encodeURIComponent(itemId)}`,
    await apiKey(),
    null,
  );
  if (reply.status === NOT_FOUND) {
    return null;
  }
  const identity = accept(reply, "ler a identidade", identitySchema);
  return identity.document ?? null;
}

const connectorSchema = z.object({
  id: z.number(),
  name: z.string(),
  imageUrl: z.string().nullish(),
  primaryColor: z.string().nullish(),
  isOpenFinance: z.boolean().nullish(),
});

export type PluggyConnector = z.infer<typeof connectorSchema>;

export async function fetchConnectors(): Promise<ReadonlyArray<PluggyConnector>> {
  return (
    await get("/connectors?countries=BR&sandbox=true", "listar os bancos", listOf(connectorSchema))
  ).results;
}
