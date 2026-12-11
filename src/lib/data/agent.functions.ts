// Conversa com o agente (Nick ou Julia) dentro do app. O texto vira um pedido (src/lib/core/agent.ts);
// o que muda dados (anotar, lembrar, categorizar) fica como proposta até a pessoa confirmar.
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database, Json } from "@/integrations/supabase/types";
import type { AgentIntent, AgentQuestion } from "@/lib/core/agent";
import { interpret } from "@/lib/core/agent";
import { categoryName } from "@/lib/core/categories";
import { addDays, monthOf, todayInSaoPaulo } from "@/lib/core/dates";
import { outflowCents, outflowGroup, summarizeFlows, toFlowTransaction } from "@/lib/core/flows";
import { formatCents } from "@/lib/core/money";
import type { HistoryTurn } from "@/lib/server/agent-ai.server";

const sendSchema = z.object({ text: z.string().trim().min(1).max(500) });
const decideSchema = z.object({
  messageId: z.uuid(),
  accept: z.boolean(),
  always: z.boolean().optional(),
});

type Admin = SupabaseClient<Database>;

// Proposta guardada em agent_messages.tool_calls (sempre um objeto com `action` e `status`).
export type AgentProposal =
  | {
      readonly action: "anotar";
      readonly status: "proposta" | "feita" | "descartada";
      readonly amountCents: number;
      readonly description: string;
      readonly categoryId: string;
      readonly date: string;
    }
  | {
      readonly action: "lembrete";
      readonly status: "proposta" | "feita" | "descartada";
      readonly title: string;
      readonly date: string;
      readonly monthlyDay: number | null;
    }
  | {
      readonly action: "categorizar";
      readonly status: "proposta" | "feita" | "descartada";
      readonly transactionId: string;
      readonly description: string;
      readonly amountCents: number;
      readonly date: string;
      readonly fromCategoryId: string;
      readonly categoryId: string;
    };

const proposalSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("anotar"),
    status: z.enum(["proposta", "feita", "descartada"]),
    amountCents: z.number().int().positive(),
    description: z.string(),
    categoryId: z.string(),
    date: z.string(),
  }),
  z.object({
    action: z.literal("lembrete"),
    status: z.enum(["proposta", "feita", "descartada"]),
    title: z.string(),
    date: z.string(),
    monthlyDay: z.number().int().nullable(),
  }),
  z.object({
    action: z.literal("categorizar"),
    status: z.enum(["proposta", "feita", "descartada"]),
    transactionId: z.string(),
    description: z.string(),
    amountCents: z.number().int(),
    date: z.string(),
    fromCategoryId: z.string(),
    categoryId: z.string(),
  }),
]);

export function readProposal(value: Json | null): AgentProposal | null {
  const parsed = proposalSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

function toJson(proposal: AgentProposal): Json {
  return { ...proposal };
}

const HELP =
  'Posso anotar um gasto ("gastei 45 no mercado"), mudar a categoria de uma compra ("muda a compra da Amazon para lazer"), criar um lembrete ("me lembra do aluguel todo dia 10") ou responder sobre seu dinheiro ("quanto gastei com mercado este mês?", "posso gastar 300?").';

interface Reply {
  readonly content: string;
  readonly proposal: AgentProposal | null;
}

const MONTH_NAME = new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" });

function monthLabel(today: string): string {
  return MONTH_NAME.format(new Date(`${today.slice(0, 7)}-15T12:00:00Z`));
}

function shortDay(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

async function monthFlows(admin: Admin, userId: string, today: string) {
  const [{ data: accounts }, { data: rows }] = await Promise.all([
    admin.from("accounts").select("id, type").eq("user_id", userId),
    admin
      .from("transactions")
      .select(
        "local_date, amount_cents, account_id, category_id, pluggy_category, installment_number, is_internal_transfer, is_card_payment, is_manual, status",
      )
      .eq("user_id", userId)
      .gte("local_date", `${today.slice(0, 7)}-01`)
      .limit(5000),
  ]);
  const types = new Map((accounts ?? []).map((account) => [account.id, account.type]));
  return summarizeFlows(
    (rows ?? []).map((row) => toFlowTransaction(row, types)),
    monthOf(today),
    today,
  );
}

async function sumAccounts(admin: Admin, userId: string, type: "BANK" | "CREDIT"): Promise<number> {
  const { data } = await admin
    .from("accounts")
    .select("balance_cents")
    .eq("user_id", userId)
    .eq("type", type);
  return (data ?? []).reduce((sum, row) => sum + Math.abs(row.balance_cents ?? 0), 0);
}

async function answer(
  admin: Admin,
  userId: string,
  question: AgentQuestion,
  today: string,
): Promise<string> {
  const month = monthLabel(today);
  switch (question.kind) {
    case "saldo": {
      const cents = await sumAccounts(admin, userId, "BANK");
      return `Somando suas contas correntes, o saldo é ${formatCents(cents)}.`;
    }
    case "fatura": {
      const cents = await sumAccounts(admin, userId, "CREDIT");
      return `As faturas abertas dos seus cartões somam ${formatCents(cents)}.`;
    }
    case "investido": {
      const { data } = await admin
        .from("investments")
        .select("gross_cents")
        .eq("user_id", userId)
        .eq("status", "ACTIVE");
      const cents = (data ?? []).reduce((sum, row) => sum + row.gross_cents, 0);
      return `Hoje você tem ${formatCents(cents)} investidos nos bancos conectados.`;
    }
    case "entradas": {
      const flows = await monthFlows(admin, userId, today);
      const top = flows.inflows[0];
      return flows.inCents === 0
        ? `Ainda não entrou dinheiro na conta corrente em ${month}.`
        : `Em ${month} entraram ${formatCents(flows.inCents)} na conta corrente${top === undefined ? "" : `, a maior parte em ${top.name.toLowerCase()}`}.`;
    }
    case "gasto_total": {
      const flows = await monthFlows(admin, userId, today);
      const spent = flows.outflows.find((group) => group.id === "mes")?.cents ?? 0;
      return `Em ${month} saíram ${formatCents(flows.outCents)} no total. Só de gastos do mês foram ${formatCents(spent)}.`;
    }
    case "gasto_categoria": {
      const flows = await monthFlows(admin, userId, today);
      const found = flows.monthCategories.find((category) => category.id === question.categoryId);
      return found === undefined
        ? `Não encontrei gastos com ${categoryName(question.categoryId)} em ${month}.`
        : `Em ${month} você gastou ${formatCents(found.cents)} com ${found.name}.`;
    }
    case "gasto_texto": {
      const pattern = `%${question.text.replaceAll("%", "")}%`;
      const [{ data: accounts }, { data }] = await Promise.all([
        admin.from("accounts").select("id, type").eq("user_id", userId),
        admin
          .from("transactions")
          .select(
            "local_date, amount_cents, account_id, category_id, pluggy_category, installment_number, is_internal_transfer, is_card_payment, is_manual, status",
          )
          .eq("user_id", userId)
          .gte("local_date", `${today.slice(0, 7)}-01`)
          .or(`description.ilike.${pattern},merchant_name.ilike.${pattern}`),
      ]);
      const types = new Map((accounts ?? []).map((account) => [account.id, account.type]));
      const cents = (data ?? [])
        .map((row) => toFlowTransaction(row, types))
        .filter((tx) => outflowGroup(tx) !== null)
        .reduce((sum, tx) => sum + outflowCents(tx), 0);
      return cents === 0
        ? `Não achei gastos com "${question.text}" em ${month}.`
        : `Em ${month} foram ${formatCents(cents)} com "${question.text}".`;
    }
    case "posso_gastar": {
      const [balance, bills] = await Promise.all([
        sumAccounts(admin, userId, "BANK"),
        sumAccounts(admin, userId, "CREDIT"),
      ]);
      const free = balance - bills;
      const after = free - question.amountCents;
      if (after >= 0) {
        return `Pode. Você tem ${formatCents(balance)} em conta e ${formatCents(bills)} em faturas abertas. Depois de gastar ${formatCents(question.amountCents)}, sobram ${formatCents(after)}.`;
      }
      return `Melhor segurar. Você tem ${formatCents(balance)} em conta e ${formatCents(bills)} em faturas abertas, então esse gasto deixaria ${formatCents(Math.abs(after))} faltando.`;
    }
    default:
      return HELP;
  }
}

async function reply(
  admin: Admin,
  userId: string,
  intent: AgentIntent,
  today: string,
): Promise<Reply> {
  switch (intent.kind) {
    case "anotar":
      return {
        content: "Anoto assim?",
        proposal: { action: "anotar", status: "proposta", ...intent },
      };
    case "lembrete":
      return {
        content: "Combinado. Crio este lembrete?",
        proposal: {
          action: "lembrete",
          status: "proposta",
          title: intent.title,
          date: intent.date,
          monthlyDay: intent.monthlyDay,
        },
      };
    case "categorizar": {
      const pattern = `%${intent.search.replaceAll("%", "")}%`;
      const { data } = await admin
        .from("transactions")
        .select("id, description, merchant_name, amount_cents, local_date, category_id")
        .eq("user_id", userId)
        .gte("local_date", addDays(today, -90))
        .or(`description.ilike.${pattern},merchant_name.ilike.${pattern}`)
        .order("occurred_at", { ascending: false })
        .limit(1);
      const tx = data?.[0];
      if (tx === undefined) {
        return {
          content: `Não achei compra com "${intent.search}" nos últimos 3 meses. Confere o nome como aparece na fatura ou no extrato?`,
          proposal: null,
        };
      }
      if (tx.category_id === intent.categoryId) {
        return {
          content: `A compra ${tx.merchant_name ?? tx.description} de ${shortDay(tx.local_date)} já está em ${categoryName(intent.categoryId)}.`,
          proposal: null,
        };
      }
      return {
        content: "Achei esta. Posso mudar a categoria?",
        proposal: {
          action: "categorizar",
          status: "proposta",
          transactionId: tx.id,
          description: tx.merchant_name ?? tx.description,
          amountCents: Math.abs(tx.amount_cents),
          date: tx.local_date,
          fromCategoryId: tx.category_id,
          categoryId: intent.categoryId,
        },
      };
    }
    case "pergunta":
      return { content: await answer(admin, userId, intent.question, today), proposal: null };
    case "ajuda":
      return { content: HELP, proposal: null };
    default:
      return { content: HELP, proposal: null };
  }
}

// Com ANTHROPIC_API_KEY no .env o agente usa IA (Claude); sem ela, ou se a IA falhar, usa as regras.
async function answerWithAi(
  admin: Admin,
  userId: string,
  agent: "nick" | "julia",
  past: ReadonlyArray<{ readonly role: string; readonly content: string }>,
  text: string,
  today: string,
): Promise<Reply> {
  const ai = await import("@/lib/server/agent-ai.server");
  if (ai.aiReady()) {
    try {
      const history = past.flatMap((turn): Array<HistoryTurn> => {
        if (turn.role === "user") {
          return [{ role: "user", content: turn.content }];
        }
        return turn.role === "assistant" ? [{ role: "assistant", content: turn.content }] : [];
      });
      return await ai.askAgent(
        admin,
        userId,
        agent === "nick" ? "Nick" : "Julia",
        history,
        text,
        today,
      );
    } catch {
      // Sem conexão com a IA agora: segue com as regras.
    }
  }
  return reply(admin, userId, interpret(text, today), today);
}

async function agentOf(admin: Admin, userId: string): Promise<"nick" | "julia"> {
  const { data } = await admin.from("profiles").select("agent").eq("user_id", userId).maybeSingle();
  return data?.agent === "nick" ? "nick" : "julia";
}

export const sendToAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => sendSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const agent = await agentOf(supabaseAdmin, context.userId);
    const today = todayInSaoPaulo();
    const { data: past } = await supabaseAdmin
      .from("agent_messages")
      .select("role, content")
      .eq("user_id", context.userId)
      .eq("channel", "app")
      .in("role", ["user", "assistant"])
      .order("created_at", { ascending: false })
      .limit(20);
    const { error } = await supabaseAdmin.from("agent_messages").insert({
      user_id: context.userId,
      agent,
      channel: "app",
      role: "user",
      content: data.text,
    });
    if (error !== null) {
      return { ok: false };
    }
    const answerTo = await answerWithAi(
      supabaseAdmin,
      context.userId,
      agent,
      (past ?? []).toReversed(),
      data.text,
      today,
    );
    await supabaseAdmin.from("agent_messages").insert({
      user_id: context.userId,
      agent,
      channel: "app",
      role: "assistant",
      content: answerTo.content,
      tool_calls: answerTo.proposal === null ? null : toJson(answerTo.proposal),
    });
    return { ok: true };
  });

async function apply(
  admin: Admin,
  userId: string,
  messageId: string,
  proposal: AgentProposal,
  always: boolean,
): Promise<string> {
  switch (proposal.action) {
    case "anotar": {
      const { error } = await admin.from("transactions").insert({
        id: crypto.randomUUID(),
        user_id: userId,
        occurred_at: `${proposal.date}T12:00:00-03:00`,
        local_date: proposal.date,
        description: proposal.description,
        amount_cents: -proposal.amountCents,
        type: "DEBIT",
        category_id: proposal.categoryId,
        user_category_override: true,
        is_manual: true,
      });
      if (error !== null) {
        throw new Error("anotar");
      }
      await admin.rpc("refresh_spend_daily", { target_user: userId, from_date: proposal.date });
      return `Anotei ${formatCents(proposal.amountCents)} em ${categoryName(proposal.categoryId)}. Já entra nas suas saídas.`;
    }
    case "lembrete": {
      const { error } = await admin.from("reminders").insert({
        user_id: userId,
        title: proposal.title,
        due_date: proposal.date,
        monthly_day: proposal.monthlyDay,
        source_message_id: messageId,
      });
      if (error !== null) {
        throw new Error("lembrete");
      }
      return proposal.monthlyDay === null
        ? `Lembrete criado para ${shortDay(proposal.date)} às 09:00.`
        : `Lembrete criado para todo dia ${String(proposal.monthlyDay)} às 09:00.`;
    }
    case "categorizar": {
      const { data: tx } = await admin
        .from("transactions")
        .select("id, local_date, merchant_cnpj, merchant_name, description")
        .eq("id", proposal.transactionId)
        .eq("user_id", userId)
        .maybeSingle();
      if (tx === null) {
        throw new Error("categorizar");
      }
      await admin
        .from("transactions")
        .update({ category_id: proposal.categoryId, user_category_override: true })
        .eq("id", tx.id);
      let from = tx.local_date;
      if (always) {
        const matchText = tx.merchant_cnpj === null ? (tx.merchant_name ?? tx.description) : null;
        await admin.from("category_rules").insert({
          user_id: userId,
          match_cnpj: tx.merchant_cnpj,
          match_text: matchText,
          category_id: proposal.categoryId,
        });
        from = "2000-01-01";
      }
      await admin.rpc("refresh_spend_daily", { target_user: userId, from_date: from });
      return `Mudei para ${categoryName(proposal.categoryId)}${always ? ", e as próximas dessa loja também vão para lá" : ""}.`;
    }
    default:
      return "Pronto.";
  }
}

export const decideAgentProposal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => decideSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ ok: boolean }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: message } = await supabaseAdmin
      .from("agent_messages")
      .select("id, agent, tool_calls")
      .eq("id", data.messageId)
      .eq("user_id", context.userId)
      .maybeSingle();
    const proposal = message === null ? null : readProposal(message.tool_calls);
    if (message === null || proposal === null || proposal.status !== "proposta") {
      return { ok: false };
    }
    let text = "Tudo bem, deixei como estava.";
    let status: AgentProposal["status"] = "descartada";
    if (data.accept) {
      try {
        text = await apply(
          supabaseAdmin,
          context.userId,
          message.id,
          proposal,
          data.always === true,
        );
        status = "feita";
      } catch {
        return { ok: false };
      }
    }
    await supabaseAdmin
      .from("agent_messages")
      .update({ tool_calls: toJson({ ...proposal, status }) })
      .eq("id", message.id);
    await supabaseAdmin.from("agent_messages").insert({
      user_id: context.userId,
      agent: message.agent,
      channel: "app",
      role: "assistant",
      content: text,
    });
    return { ok: true };
  });
