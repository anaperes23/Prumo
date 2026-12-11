// Agente do Prumo (Julia ou Nick) com IA: o Claude conversa e decide quais ferramentas usar,
// e as ferramentas leem os números direto do banco. Nada muda sem o ok da pessoa: mudar categoria,
// anotar gasto e criar lembrete viram propostas que a tela mostra com "Confirmar".
// Só roda no servidor; a chave fica em ANTHROPIC_API_KEY no .env.
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database, TransactionRow } from "@/integrations/supabase/types";
import type { Bill, CardTransaction } from "@/lib/core/cards";
import { currentBill, inferClosingDate, lastClosedBill, nextDates } from "@/lib/core/cards";
import type { CategoryId } from "@/lib/core/categories";
import { CATEGORIES, categoryName, isCategoryId } from "@/lib/core/categories";
import { addDays, monthOf } from "@/lib/core/dates";
import { summarizeFlows, toFlowTransaction } from "@/lib/core/flows";
import { investmentCategory, investmentCategoryName } from "@/lib/core/investments";
import { formatCents } from "@/lib/core/money";

type Admin = SupabaseClient<Database>;

const MODEL = "claude-opus-5-5";
const MAX_ROUNDS = 6;

export type AiProposal =
  | {
      readonly action: "anotar";
      readonly status: "proposta";
      readonly amountCents: number;
      readonly description: string;
      readonly categoryId: string;
      readonly date: string;
    }
  | {
      readonly action: "lembrete";
      readonly status: "proposta";
      readonly title: string;
      readonly date: string;
      readonly monthlyDay: number | null;
    }
  | {
      readonly action: "categorizar";
      readonly status: "proposta";
      readonly transactionId: string;
      readonly description: string;
      readonly amountCents: number;
      readonly date: string;
      readonly fromCategoryId: string;
      readonly categoryId: string;
    };

export interface AiReply {
  readonly content: string;
  readonly proposal: AiProposal | null;
}

export interface HistoryTurn {
  readonly role: "user" | "assistant";
  readonly content: string;
}

export function aiReady(): boolean {
  return (process.env["ANTHROPIC_API_KEY"] ?? "").trim() !== "";
}

const SPENDING_IDS = CATEGORIES.filter((category) => category.spending).map(
  (category) => category.id,
);

function money(cents: number): string {
  return formatCents(cents);
}

// Ferramentas que o Claude pode chamar. Strict: o schema é garantido pela API.
const TOOLS: Array<Anthropic.Beta.BetaTool> = [
  {
    name: "resumo_do_mes",
    description:
      "Entradas e saídas de um mês nas contas correntes (regime de caixa: o cartão entra quando a fatura é paga), por grupo e por categoria. Use para perguntas sobre quanto entrou, saiu ou sobrou.",
    input_schema: {
      type: "object",
      properties: {
        mes: { type: "string", description: "Mês no formato AAAA-MM. Vazio = mês atual." },
      },
      required: ["mes"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "faturas_dos_cartoes",
    description:
      "Para cada cartão: a fatura atual (valor, vencimento, situação), onde mais se gastou nela (por categoria e por loja), parcelas, encargos e a comparação com a fatura anterior. Use para 'por que minha fatura está alta'.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "buscar_lancamentos",
    description:
      "Procura lançamentos (compras, débitos, Pix) por texto e/ou categoria num período. Devolve id, data, descrição, valor, categoria e conta. Use antes de propor mudar a categoria de uma compra.",
    input_schema: {
      type: "object",
      properties: {
        texto: {
          type: "string",
          description: "Parte do nome da loja ou da descrição. Vazio = qualquer.",
        },
        categoria: { type: "string", description: "Id da categoria do Prumo. Vazio = qualquer." },
        de: { type: "string", description: "Data inicial AAAA-MM-DD." },
        ate: { type: "string", description: "Data final AAAA-MM-DD." },
      },
      required: ["texto", "categoria", "de", "ate"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "investimentos",
    description:
      "Carteira de investimentos: total, por categoria (renda fixa, Tesouro, fundos, renda variável, previdência) e cada investimento com valor e variação desde a primeira foto guardada. Use para perguntas sobre a carteira e o que está caindo ou subindo.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "saldos",
    description: "Saldo de cada conta corrente e o total.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "propor_mudar_categoria",
    description:
      "Propõe mudar a categoria de um lançamento. A pessoa confirma na tela; nada muda antes disso. Use o id que veio de buscar_lancamentos.",
    input_schema: {
      type: "object",
      properties: {
        transacao_id: { type: "string" },
        categoria: { type: "string", enum: SPENDING_IDS },
      },
      required: ["transacao_id", "categoria"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "propor_anotacao",
    description:
      "Propõe anotar um gasto feito fora dos bancos conectados (ex.: dinheiro vivo). A pessoa confirma.",
    input_schema: {
      type: "object",
      properties: {
        valor_reais: { type: "number" },
        descricao: { type: "string" },
        categoria: { type: "string", enum: SPENDING_IDS },
        data: { type: "string", description: "AAAA-MM-DD" },
      },
      required: ["valor_reais", "descricao", "categoria", "data"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "propor_lembrete",
    description: "Propõe criar um lembrete (às 09:00 do dia). A pessoa confirma.",
    input_schema: {
      type: "object",
      properties: {
        titulo: { type: "string" },
        data: { type: "string", description: "AAAA-MM-DD da primeira vez" },
        dia_do_mes: { type: "integer", description: "Para repetir todo mês; 0 = não repete." },
      },
      required: ["titulo", "data", "dia_do_mes"],
      additionalProperties: false,
    },
    strict: true,
  },
];

function systemPrompt(agent: "Julia" | "Nick"): string {
  const style =
    agent === "Nick"
      ? "Você é o Nick: direto ao ponto, números primeiro, frases curtas."
      : "Você é a Julia: explica com calma, em linguagem simples, e sugere o próximo passo.";
  return [
    `Você é o agente de finanças pessoais do app Prumo, em português do Brasil. ${style}`,
    "Os dados vêm do Open Finance (bancos e cartões conectados) e das ferramentas abaixo. Sempre use as ferramentas para qualquer número: nunca invente valores, datas ou lojas. Se a ferramenta não trouxer o dado, diga que ainda não chegou do banco.",
    "Valores em reais no formato R$ 1.234,56. Seja breve: 2 a 6 frases ou uma lista curta. Quando explicar uma fatura alta, aponte as maiores categorias e lojas, parcelas e encargos, e compare com a fatura anterior.",
    "Para mudar dados (categoria de uma compra, anotar gasto, criar lembrete) use só as ferramentas propor_*: elas criam uma proposta que a pessoa confirma na tela. Proponha uma coisa por vez e diga o que vai mudar. Para mudar categoria, primeiro ache a compra com buscar_lancamentos.",
    `Categorias do Prumo (id: nome): ${CATEGORIES.filter((category) => category.spending)
      .map((category) => `${category.id}: ${category.name}`)
      .join("; ")}.`,
    "Você não dá recomendação de investimento personalizada (comprar, vender, trocar ativo): pode explicar o que os números mostram.",
  ].join("\n");
}

const monthSchema = z.object({ mes: z.string() });
const searchSchema = z.object({
  texto: z.string(),
  categoria: z.string(),
  de: z.string(),
  ate: z.string(),
});
const recategorizeSchema = z.object({ transacao_id: z.string().min(1), categoria: z.string() });
const noteSchema = z.object({
  valor_reais: z.number().positive(),
  descricao: z.string().min(1).max(120),
  categoria: z.string(),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
});
const reminderSchema = z.object({
  titulo: z.string().min(1).max(120),
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
  dia_do_mes: z.number().int().min(0).max(28),
});

export interface Context {
  readonly admin: Admin;
  readonly userId: string;
  readonly today: string;
  proposal: AiProposal | null;
}

async function accountsOf(ctx: Context) {
  const { data } = await ctx.admin
    .from("accounts")
    .select("id, type, name, number_last4, balance_cents")
    .eq("user_id", ctx.userId);
  return data ?? [];
}

async function monthSummary(ctx: Context, month: string): Promise<string> {
  const accounts = await accountsOf(ctx);
  const end = addDays(`${month === "" ? monthOf(ctx.today) : month}-28`, 4);
  const start = `${month === "" ? monthOf(ctx.today) : month}-01`;
  const { data } = await ctx.admin
    .from("transactions")
    .select(
      "local_date, amount_cents, account_id, category_id, pluggy_category, installment_number, is_internal_transfer, is_card_payment, is_manual, status",
    )
    .eq("user_id", ctx.userId)
    .gte("local_date", start)
    .lte("local_date", end)
    .limit(5000);
  const types = new Map(accounts.map((account) => [account.id, account.type]));
  const flows = summarizeFlows(
    (data ?? []).map((row) => toFlowTransaction(row, types)),
    start.slice(0, 7),
    ctx.today,
  );
  return JSON.stringify({
    mes: start.slice(0, 7),
    entrou: money(flows.inCents),
    saiu: money(flows.outCents),
    sobrou: money(flows.leftCents),
    entradas: flows.inflows.map((group) => ({ grupo: group.name, valor: money(group.cents) })),
    saidas: flows.outflows.map((group) => ({ grupo: group.name, valor: money(group.cents) })),
    saidas_por_categoria: flows.outflowChildren.map((child) => ({
      categoria: child.name,
      valor: money(child.cents),
    })),
  });
}

function toCardTx(tx: TransactionRow): CardTransaction {
  return {
    localDate: tx.local_date,
    amountCents: tx.amount_cents,
    status: tx.status,
    billId: tx.bill_id,
    isCardPayment: tx.is_card_payment,
    installmentNumber: tx.installment_number,
    totalInstallments: tx.total_installments,
    description: tx.description,
  };
}

function topBy<T>(
  rows: ReadonlyArray<T>,
  key: (row: T) => string,
  cents: (row: T) => number,
  n: number,
) {
  const sums = new Map<string, number>();
  for (const row of rows) {
    sums.set(key(row), (sums.get(key(row)) ?? 0) + cents(row));
  }
  return Array.from(sums.entries())
    .filter(([, value]) => value > 0)
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, value]) => ({ nome: name, valor: money(value) }));
}

async function cardBills(ctx: Context): Promise<string> {
  const accounts = (await accountsOf(ctx)).filter((account) => account.type === "CREDIT");
  if (accounts.length === 0) {
    return JSON.stringify({ cartoes: [] });
  }
  const ids = accounts.map((account) => account.id);
  const [{ data: billRows }, { data: txRows }] = await Promise.all([
    ctx.admin
      .from("bills")
      .select("*")
      .in("account_id", ids)
      .order("due_date", { ascending: false }),
    ctx.admin
      .from("transactions")
      .select("*")
      .in("account_id", ids)
      .gte("local_date", addDays(ctx.today, -150))
      .lte("local_date", ctx.today)
      .limit(3000),
  ]);
  const cards = accounts.map((account) => {
    const bills: Array<Bill> = (billRows ?? [])
      .filter((bill) => bill.account_id === account.id)
      .map((bill) => ({
        id: bill.id,
        dueDate: bill.due_date,
        closingDate: bill.closing_date,
        totalCents: bill.total_cents,
        paid: bill.paid,
      }));
    const own = (txRows ?? []).filter((tx) => tx.account_id === account.id);
    const cardTx = own.map((tx) => toCardTx(tx));
    const dates = nextDates(bills, ctx.today, null);
    const last = lastClosedBill(bills, ctx.today);
    const lastClosing = last === null ? null : inferClosingDate(last);
    const openTx = own.filter(
      (tx) =>
        !tx.is_card_payment &&
        tx.amount_cents > 0 &&
        (lastClosing === null || tx.local_date > lastClosing),
    );
    const openCents = openTx.reduce((sum, tx) => sum + tx.amount_cents, 0);
    const shown = currentBill(bills, cardTx, ctx.today, {
      cents: openCents,
      closing: dates.closing,
      due: dates.due,
      status: "aberta",
    });
    // Compras da fatura mostrada: a fechada (entre o fechamento anterior e o dela) ou a aberta.
    const shownBill = bills.find((bill) => bill.dueDate === shown.due) ?? null;
    let purchases = openTx;
    if (shownBill !== null && shown.status !== "aberta") {
      const closing = inferClosingDate(shownBill);
      const previous = bills.find((bill) => bill.dueDate < shownBill.dueDate) ?? null;
      const from = previous === null ? addDays(closing, -31) : inferClosingDate(previous);
      purchases = own.filter(
        (tx) =>
          !tx.is_card_payment &&
          tx.amount_cents > 0 &&
          (tx.bill_id === shownBill.id ||
            (tx.bill_id === null && tx.local_date > from && tx.local_date <= closing)),
      );
    }
    const previousBill =
      bills.find((bill) => shown.due !== null && bill.dueDate < shown.due) ?? null;
    const installments = purchases.filter((tx) => (tx.total_installments ?? 0) > 1);
    const charges = purchases.filter(
      (tx) => tx.category_id === "impostos" || tx.category_id === "emprestimos",
    );
    return {
      cartao: `${account.name ?? "Cartão"} ${account.number_last4 ?? ""}`.trim(),
      fatura_atual: {
        valor: money(shown.cents),
        vence: shown.due,
        fecha: shown.closing,
        situacao: shown.status,
      },
      fatura_anterior:
        previousBill === null
          ? null
          : { valor: money(previousBill.totalCents), venceu: previousBill.dueDate },
      maiores_categorias: topBy(
        purchases,
        (tx) => categoryName(tx.category_id),
        (tx) => tx.amount_cents,
        6,
      ),
      maiores_lojas: topBy(
        purchases,
        (tx) => tx.merchant_name ?? tx.description,
        (tx) => tx.amount_cents,
        8,
      ),
      parcelas_na_fatura: {
        quantidade: installments.length,
        valor: money(installments.reduce((sum, tx) => sum + tx.amount_cents, 0)),
      },
      juros_iof_e_refinanciamento: money(charges.reduce((sum, tx) => sum + tx.amount_cents, 0)),
    };
  });
  return JSON.stringify({ hoje: ctx.today, cartoes: cards });
}

async function searchTransactions(
  ctx: Context,
  input: z.infer<typeof searchSchema>,
): Promise<string> {
  const accounts = await accountsOf(ctx);
  const names = new Map(
    accounts.map((account) => [
      account.id,
      `${account.name ?? ""} ${account.number_last4 ?? ""}`.trim(),
    ]),
  );
  const from = /^\d{4}-\d{2}-\d{2}$/u.test(input.de) ? input.de : addDays(ctx.today, -90);
  const to = /^\d{4}-\d{2}-\d{2}$/u.test(input.ate) ? input.ate : ctx.today;
  let query = ctx.admin
    .from("transactions")
    .select(
      "id, local_date, description, merchant_name, amount_cents, category_id, account_id, installment_number, total_installments",
    )
    .eq("user_id", ctx.userId)
    .gte("local_date", from)
    .lte("local_date", to);
  const text = input.texto.replaceAll(/[%,()]/gu, " ").trim();
  if (text !== "") {
    query = query.or(`description.ilike.%${text}%,merchant_name.ilike.%${text}%`);
  }
  if (isCategoryId(input.categoria)) {
    query = query.eq("category_id", input.categoria);
  }
  const { data } = await query.order("local_date", { ascending: false }).limit(25);
  return JSON.stringify({
    lancamentos: (data ?? []).map((tx) => ({
      id: tx.id,
      data: tx.local_date,
      descricao: tx.merchant_name ?? tx.description,
      valor: money(Math.abs(tx.amount_cents)),
      tipo: tx.amount_cents > 0 ? "credito_ou_compra_no_cartao" : "debito",
      categoria: tx.category_id,
      conta: tx.account_id === null ? "anotação" : (names.get(tx.account_id) ?? ""),
      parcela:
        tx.installment_number !== null && tx.total_installments !== null
          ? `${String(tx.installment_number)}/${String(tx.total_installments)}`
          : null,
    })),
  });
}

async function investments(ctx: Context): Promise<string> {
  const { data: rows } = await ctx.admin
    .from("investments")
    .select("id, name, type, subtype, issuer, gross_cents, rate, rate_type, due_date")
    .eq("user_id", ctx.userId)
    .eq("status", "ACTIVE");
  const list = rows ?? [];
  const { data: snaps } = await ctx.admin
    .from("investment_snapshots")
    .select("investment_id, taken_at, gross_cents")
    .in(
      "investment_id",
      list.map((inv) => inv.id),
    )
    .order("taken_at");
  const first = new Map<string, { at: string; cents: number }>();
  for (const snap of snaps ?? []) {
    if (!first.has(snap.investment_id)) {
      first.set(snap.investment_id, { at: snap.taken_at.slice(0, 10), cents: snap.gross_cents });
    }
  }
  const total = list.reduce((sum, inv) => sum + inv.gross_cents, 0);
  const byCategory = new Map<string, number>();
  for (const inv of list) {
    const name = investmentCategoryName(investmentCategory(inv.type, inv.subtype));
    byCategory.set(name, (byCategory.get(name) ?? 0) + inv.gross_cents);
  }
  return JSON.stringify({
    total: money(total),
    por_categoria: Array.from(byCategory.entries()).map(([name, cents]) => ({
      categoria: name,
      valor: money(cents),
      parte: `${String(Math.round((cents / Math.max(1, total)) * 100))}%`,
    })),
    investimentos: list
      .toSorted((a, b) => b.gross_cents - a.gross_cents)
      .map((inv) => {
        const start = first.get(inv.id);
        const change =
          start === undefined || start.cents === 0
            ? null
            : (inv.gross_cents - start.cents) / start.cents;
        return {
          nome: inv.name,
          categoria: investmentCategoryName(investmentCategory(inv.type, inv.subtype)),
          valor: money(inv.gross_cents),
          variacao_desde: start?.at ?? null,
          variacao: change === null ? null : `${(change * 100).toFixed(2)}%`,
        };
      }),
    observacao:
      "O Prumo guarda uma foto por dia desde que os bancos foram conectados; a variação cobre só esse período.",
  });
}

async function balances(ctx: Context): Promise<string> {
  const banks = (await accountsOf(ctx)).filter((account) => account.type === "BANK");
  return JSON.stringify({
    total: money(banks.reduce((sum, account) => sum + (account.balance_cents ?? 0), 0)),
    contas: banks.map((account) => ({
      conta: account.name,
      saldo: money(account.balance_cents ?? 0),
    })),
  });
}

async function proposeRecategorize(
  ctx: Context,
  input: z.infer<typeof recategorizeSchema>,
): Promise<string> {
  if (!isCategoryId(input.categoria)) {
    return "Categoria desconhecida.";
  }
  const { data: tx } = await ctx.admin
    .from("transactions")
    .select("id, description, merchant_name, amount_cents, local_date, category_id")
    .eq("id", input.transacao_id)
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (tx === null) {
    return "Lançamento não encontrado. Use buscar_lancamentos para achar o id certo.";
  }
  ctx.proposal = {
    action: "categorizar",
    status: "proposta",
    transactionId: tx.id,
    description: tx.merchant_name ?? tx.description,
    amountCents: Math.abs(tx.amount_cents),
    date: tx.local_date,
    fromCategoryId: tx.category_id,
    categoryId: input.categoria,
  };
  return `Proposta criada: ${tx.merchant_name ?? tx.description} de ${categoryName(tx.category_id)} para ${categoryName(input.categoria)}. A pessoa vai confirmar na tela.`;
}

function proposeNote(ctx: Context, input: z.infer<typeof noteSchema>): string {
  const category: CategoryId = isCategoryId(input.categoria) ? input.categoria : "outros";
  ctx.proposal = {
    action: "anotar",
    status: "proposta",
    amountCents: Math.round(input.valor_reais * 100),
    description: input.descricao,
    categoryId: category,
    date: input.data,
  };
  return "Proposta de anotação criada. A pessoa vai confirmar na tela.";
}

function proposeReminder(ctx: Context, input: z.infer<typeof reminderSchema>): string {
  ctx.proposal = {
    action: "lembrete",
    status: "proposta",
    title: input.titulo,
    date: input.data,
    monthlyDay: input.dia_do_mes === 0 ? null : input.dia_do_mes,
  };
  return "Proposta de lembrete criada. A pessoa vai confirmar na tela.";
}

// Exportada para conferir as ferramentas sem chamar a IA.
export function runTool(ctx: Context, call: Anthropic.Beta.BetaToolUseBlock): Promise<string> | string {
  const input = call.input;
  switch (call.name) {
    case "resumo_do_mes": {
      const parsed = monthSchema.safeParse(input);
      return parsed.success
        ? monthSummary(ctx, /^\d{4}-\d{2}$/u.test(parsed.data.mes) ? parsed.data.mes : "")
        : "Entrada inválida.";
    }
    case "faturas_dos_cartoes":
      return cardBills(ctx);
    case "buscar_lancamentos": {
      const parsed = searchSchema.safeParse(input);
      return parsed.success ? searchTransactions(ctx, parsed.data) : "Entrada inválida.";
    }
    case "investimentos":
      return investments(ctx);
    case "saldos":
      return balances(ctx);
    case "propor_mudar_categoria": {
      const parsed = recategorizeSchema.safeParse(input);
      return parsed.success ? proposeRecategorize(ctx, parsed.data) : "Entrada inválida.";
    }
    case "propor_anotacao": {
      const parsed = noteSchema.safeParse(input);
      return parsed.success ? proposeNote(ctx, parsed.data) : "Entrada inválida.";
    }
    case "propor_lembrete": {
      const parsed = reminderSchema.safeParse(input);
      return parsed.success ? proposeReminder(ctx, parsed.data) : "Entrada inválida.";
    }
    default:
      return "Ferramenta desconhecida.";
  }
}

function textOf(content: ReadonlyArray<Anthropic.Beta.BetaContentBlock>): string {
  return content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("\n")
    .trim();
}

// Uma resposta do agente: conversa com o Claude, roda as ferramentas pedidas e devolve o texto final
// (e a proposta, se alguma ferramenta propor_* foi usada).
export function askAgent(
  admin: Admin,
  userId: string,
  agent: "Julia" | "Nick",
  history: ReadonlyArray<HistoryTurn>,
  text: string,
  today: string,
): Promise<AiReply> {
  // Chave da organização (sem workspace) precisa dizer o workspace em ANTHROPIC_WORKSPACE_ID.
  const workspace = (process.env["ANTHROPIC_WORKSPACE_ID"] ?? "").trim();
  const client = new Anthropic(
    workspace === "" ? {} : { defaultHeaders: { "anthropic-workspace-id": workspace } },
  );
  const ctx: Context = { admin, userId, today, proposal: null };
  const messages: Array<Anthropic.Beta.BetaMessageParam> = [
    ...history.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: "user", content: `Hoje é ${today}.\n\n${text}` },
  ];
  const step = async (round: number): Promise<AiReply> => {
    if (round >= MAX_ROUNDS) {
      return {
        content:
          "Essa pergunta precisou de mais passos do que consigo agora. Pode reformular de um jeito mais específico?",
        proposal: ctx.proposal,
      };
    }
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16_000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium" },
      cache_control: { type: "ephemeral" },
      system: systemPrompt(agent),
      tools: TOOLS,
      messages,
    });
    if (response.stop_reason === "refusal") {
      return {
        content:
          "Não consigo ajudar com isso. Posso olhar suas faturas, saídas, investimentos ou mudar a categoria de uma compra.",
        proposal: null,
      };
    }
    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      return step(round + 1);
    }
    const calls = response.content.filter(
      (block): block is Anthropic.Beta.BetaToolUseBlock => block.type === "tool_use",
    );
    if (response.stop_reason !== "tool_use" || calls.length === 0) {
      const answer = textOf(response.content);
      return { content: answer === "" ? "Pronto." : answer, proposal: ctx.proposal };
    }
    messages.push({ role: "assistant", content: response.content });
    const results = await Promise.all(
      calls.map(async (call): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        try {
          return { type: "tool_result", tool_use_id: call.id, content: await runTool(ctx, call) };
        } catch {
          return {
            type: "tool_result",
            tool_use_id: call.id,
            content: "Falhou ao ler os dados.",
            is_error: true,
          };
        }
      }),
    );
    messages.push({ role: "user", content: results });
    return step(round + 1);
  };
  return step(0);
}
