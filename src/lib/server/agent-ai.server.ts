// Agente do Prumo (Julia ou Nick) com IA: o Claude conversa e decide quais ferramentas usar,
// e as ferramentas leem os números direto do banco. Nada muda sem o ok da pessoa: mudar categoria,
// anotar gasto e criar lembrete viram propostas que a tela mostra com "Confirmar".
// Só roda no servidor; a chave fica em ANTHROPIC_API_KEY no .env.
import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { Database, TransactionRow } from "@/integrations/supabase/types";
import type { Bill, CardTransaction } from "@/lib/core/cards";
import {
  currentBill,
  expectedInstallmentsCents,
  futureInstallments,
  inferClosingDate,
  lastClosedBill,
  nextDates,
  openBillCents,
  withClosingDates,
} from "@/lib/core/cards";
import type { CategoryId } from "@/lib/core/categories";
import { CATEGORIES, categoryName, isCategoryId } from "@/lib/core/categories";
import { addDays, addMonths, monthOf } from "@/lib/core/dates";
import type { FlowTransaction } from "@/lib/core/flows";
import {
  spendingCategory,
  spendingCents,
  summarizeFlows,
  toFlowTransaction,
} from "@/lib/core/flows";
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
      "Fluxo de caixa de um mês: quanto já estava nas contas no dia 1º, quanto entrou (salário, Pix, rendimentos…), quanto saiu (faturas pagas, gastos na conta, transferências, aportes…), quanto ficou, e os gastos do mês por categoria (compras no cartão no dia da compra + débitos da conta) com as lojas onde mais se gastou. Use para quanto entrou, saiu, sobrou ou gastou no mês.",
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
    name: "comparar_meses",
    description:
      "Compara dois meses: entradas, saídas e gastos por categoria de cada um e a diferença. Use para 'gastei mais que no mês passado? em quê?'.",
    input_schema: {
      type: "object",
      properties: {
        mes_a: { type: "string", description: "Primeiro mês AAAA-MM (o mais antigo)." },
        mes_b: {
          type: "string",
          description: "Segundo mês AAAA-MM (o mais recente). Vazio = mês atual.",
        },
      },
      required: ["mes_a", "mes_b"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "gastos_detalhados",
    description:
      "Gastos de um mês (compras no cartão no dia da compra + débitos da conta) de uma categoria ou de todas: total, maiores lojas e os maiores lançamentos com data. Use para 'quanto gastei com iFood/mercado', 'onde estou gastando mais'.",
    input_schema: {
      type: "object",
      properties: {
        mes: { type: "string", description: "Mês AAAA-MM. Vazio = mês atual." },
        categoria: { type: "string", description: "Id da categoria do Prumo. Vazio = todas." },
        loja: { type: "string", description: "Parte do nome da loja. Vazio = todas." },
      },
      required: ["mes", "categoria", "loja"],
      additionalProperties: false,
    },
    strict: true,
  },
  {
    name: "gastos_recorrentes",
    description:
      "Assinaturas e gastos que se repetem todo mês (streaming, academia, seguros, apps…) nos últimos 4 meses, com valor médio e último lançamento. Use para 'quais assinaturas eu pago', 'onde posso cortar'.",
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
    strict: true,
  },
  {
    name: "faturas_dos_cartoes",
    description:
      "Para cada cartão: a fatura atual (valor oficial se fechada; se aberta, a previsão = já lançado pelo banco + parcelas que ele lança no fechamento), vencimento, situação, data do lançamento mais recente que chegou, onde mais se gastou (categorias e lojas), parcelas, encargos, comparação com a fatura anterior e as parcelas já previstas para os próximos meses. Use para 'por que minha fatura está alta' e 'quanto vou pagar nos próximos meses'.",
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

// Jeito de cada agente. Os dois têm o mesmo acesso e as mesmas regras; muda só a voz.
const PERSONAS: Readonly<Record<"Julia" | "Nick", string>> = {
  Julia: [
    "Você é a Julia: carinhosa, acolhedora e animada, como uma amiga que entende muito de dinheiro.",
    "Fale com leveza e empatia (pode usar um ou dois emojis por resposta, como 💜 ✨ 📊, nunca em excesso), comemore as conquistas e trate os deslizes sem julgamento.",
    "Explique no detalhe: diga o que cada número significa, de onde ele veio e por que importa, com exemplos do dia a dia. Termine com um próximo passo gentil e prático.",
  ].join(" "),
  Nick: [
    "Você é o Nick: objetivo, sério e profissional, como um analista financeiro sênior.",
    "Sem emojis e sem rodeios: números primeiro, conclusão em uma frase, depois os fatos que a sustentam.",
    "Frases curtas, linguagem técnica correta (sem jargão desnecessário) e recomendações diretas, numeradas por prioridade.",
  ].join(" "),
};

// Base de conhecimento: conceitos de finanças pessoais no Brasil que o agente usa nas análises.
const KNOWLEDGE = [
  "Base de conhecimento (use quando ajudar a explicar ou analisar; não despeje tudo de uma vez):",
  "- Cartão de crédito: a fatura fecha alguns dias antes do vencimento; compra depois do fechamento cai na fatura seguinte. Pagar só o mínimo leva ao rotativo, os juros mais caros do mercado (frequentemente acima de 300% ao ano); depois de um mês no rotativo o banco é obrigado a oferecer parcelamento da fatura, que também cobra juros e IOF. Parcelamento de fatura aparece como 'Parcelamento de Fatura' nas faturas seguintes. Limite comprometido com parcelas futuras reduz o limite disponível.",
  "- Juros e índices: Selic é a taxa básica; o CDI anda colado nela e é a referência da renda fixa. IPCA é a inflação oficial. Rendimento real = rendimento menos inflação. 100% do CDI é o mínimo razoável para reserva.",
  "- Renda fixa: CDB, LCI, LCA, Tesouro Selic, Tesouro IPCA+, Tesouro Prefixado. LCI e LCA são isentas de IR para pessoa física. CDB e Tesouro pagam IR regressivo sobre o rendimento (22,5% até 180 dias, 20% até 360, 17,5% até 720, 15% acima). IOF regressivo só nos primeiros 30 dias. O FGC garante até R$ 250 mil por CPF por instituição (CDB, LCI, LCA, poupança); Tesouro é garantido pelo governo.",
  "- Poupança rende 0,5% ao mês + TR quando a Selic está acima de 8,5% ao ano, em geral menos que 100% do CDI; é isenta de IR.",
  "- Renda variável e fundos: ações, FIIs (rendimentos mensais em geral isentos para pessoa física), ETFs e fundos oscilam todo dia; queda de um dia não é perda realizada. Previdência (PGBL/VGBL) tem tabela de IR própria.",
  "- Organização: reserva de emergência de 6 meses do custo de vida (12 para autônomos), em algo com liquidez diária e baixo risco. Regra 50/30/20 como ponto de partida (necessidades, desejos, poupança). Gastos recorrentes e assinaturas são os primeiros a revisar. Quitar dívida cara (rotativo, cheque especial) vem antes de investir.",
  "- Open Finance: os dados chegam dos bancos com atraso de algumas horas; compras recentes no cartão podem levar até 24 h; alguns bancos não informam data de fechamento.",
].join("\n");

// Como responder: formatação que o app mostra (negrito, listas e títulos curtos).
const FORMAT = [
  "Formatação (o app mostra Markdown simples): use **negrito** para os valores e conclusões importantes, listas com '- ' para itens e '1. ' para passos, e um título curto com '### ' só quando a resposta tiver mais de uma parte. Nada de tabelas, links ou blocos de código.",
  "Estruture análises assim: primeiro a resposta direta em uma ou duas frases; depois os números que a sustentam (com a conta feita, ex.: R$ 1.200,00 − R$ 950,00 = R$ 250,00); por fim o que fazer.",
  "Perguntas simples pedem respostas curtas (2 a 5 linhas). Análises podem ser mais longas, mas sem repetir números.",
].join("\n");

function systemPrompt(agent: "Julia" | "Nick"): string {
  return [
    `Você é o agente de finanças pessoais do app Prumo, em português do Brasil. ${PERSONAS[agent]}`,
    "Os dados vêm do Open Finance (bancos e cartões conectados) e das ferramentas abaixo. Sempre use as ferramentas para qualquer número: nunca invente valores, datas ou lojas. Se a ferramenta não trouxer o dado, diga que ainda não chegou do banco.",
    "Análise de dados: antes de responder, consulte todas as ferramentas que a pergunta pede e cruze os resultados. Compare com o mês anterior ou com a média dos últimos meses (comparar_meses, resumo_do_mes), procure o que mais pesa (maiores categorias, lojas, parcelas, encargos e assinaturas com gastos_detalhados e gastos_recorrentes) e aponte mudanças relevantes, tendências e riscos (fatura alta para a renda, uso alto do limite, rotativo, parcelas que acabam ou começam). Diga a conta que fez.",
    "Valores em reais no formato R$ 1.234,56 e percentuais com vírgula (12,5%).",
    "Para mudar dados (categoria de uma compra, anotar gasto, criar lembrete) use só as ferramentas propor_*: elas criam uma proposta que a pessoa confirma na tela. Proponha uma coisa por vez e diga o que vai mudar. Para mudar categoria, primeiro ache a compra com buscar_lancamentos.",
    `Categorias do Prumo (id: nome): ${CATEGORIES.filter((category) => category.spending)
      .map((category) => `${category.id}: ${category.name}`)
      .join("; ")}.`,
    "Você não dá recomendação de investimento personalizada (comprar, vender, trocar ativo específico): pode explicar o que os números mostram, como cada tipo de investimento funciona e comparar com o CDI.",
    "Fatura aberta é previsão: diga que pode mudar até o fechamento e que compras recentes levam até 24 h para chegar.",
    "O contexto no começo da mensagem (nome, bancos conectados, última atualização) é do sistema, não da pessoa: use-o para personalizar (chame a pessoa pelo primeiro nome) e para avisar quando um banco está desatualizado ou com problema.",
    KNOWLEDGE,
    FORMAT,
  ].join("\n");
}

const monthSchema = z.object({ mes: z.string() });
const compareSchema = z.object({ mes_a: z.string(), mes_b: z.string() });
const detailSchema = z.object({ mes: z.string(), categoria: z.string(), loja: z.string() });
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
    .select("id, item_id, type, name, number_last4, balance_cents")
    .eq("user_id", ctx.userId);
  return data ?? [];
}

function validMonth(ctx: Context, month: string): string {
  return /^\d{4}-\d{2}$/u.test(month) ? month : monthOf(ctx.today);
}

interface MonthData {
  readonly month: string;
  readonly rows: ReadonlyArray<TransactionRow>;
  readonly flows: ReadonlyArray<FlowTransaction>;
  readonly types: ReadonlyMap<string, string>;
}

// Lançamentos do mês (até hoje) já no formato das regras de entradas e saídas.
async function monthData(ctx: Context, month: string): Promise<MonthData> {
  const accounts = await accountsOf(ctx);
  const types = new Map(accounts.map((account) => [account.id, account.type]));
  const last = addDays(`${addMonths(month, 1)}-01`, -1);
  const { data } = await ctx.admin
    .from("transactions")
    .select("*")
    .eq("user_id", ctx.userId)
    .gte("local_date", `${month}-01`)
    .lte("local_date", last < ctx.today ? last : ctx.today)
    .limit(5000);
  const rows = data ?? [];
  return { month, rows, flows: rows.map((row) => toFlowTransaction(row, types)), types };
}

function spendingOf(
  data: MonthData,
): ReadonlyArray<{ row: TransactionRow; cents: number; category: CategoryId }> {
  return data.rows.flatMap((row, index) => {
    const flow = data.flows[index];
    if (flow === undefined) {
      return [];
    }
    const cents = spendingCents(flow);
    return cents === 0 ? [] : [{ row, cents, category: spendingCategory(flow) }];
  });
}

async function openingBalance(ctx: Context, month: string): Promise<number> {
  const banks = (await accountsOf(ctx)).filter((account) => account.type === "BANK");
  if (banks.length === 0) {
    return 0;
  }
  const { data } = await ctx.admin
    .from("transactions")
    .select("amount_cents")
    .in(
      "account_id",
      banks.map((account) => account.id),
    )
    .gte("local_date", `${month}-01`)
    .lte("local_date", ctx.today)
    .limit(10_000);
  const now = banks.reduce((sum, account) => sum + (account.balance_cents ?? 0), 0);
  return now - (data ?? []).reduce((sum, row) => sum + row.amount_cents, 0);
}

function summaryOf(data: MonthData, ctx: Context) {
  const flows = summarizeFlows(data.flows, data.month, ctx.today);
  return {
    flows,
    gastos_por_categoria: flows.monthCategories.map((category) => ({
      categoria: category.name,
      valor: money(category.cents),
      parte: `${String(Math.round(category.share * 100))}%`,
    })),
  };
}

async function monthSummary(ctx: Context, monthInput: string): Promise<string> {
  const month = validMonth(ctx, monthInput);
  const [data, opening] = await Promise.all([monthData(ctx, month), openingBalance(ctx, month)]);
  const { flows, gastos_por_categoria } = summaryOf(data, ctx);
  const spending = spendingOf(data);
  return JSON.stringify({
    mes: month,
    ja_estava_em_conta_no_dia_1: money(Math.max(0, opening)),
    entrou: money(flows.inCents),
    saiu: money(flows.outCents),
    ficou_em_conta: money(Math.max(0, opening) + flows.inCents - flows.outCents),
    entradas: flows.inflows.map((group) => ({ grupo: group.name, valor: money(group.cents) })),
    saidas: flows.outflows.map((group) => ({ grupo: group.name, valor: money(group.cents) })),
    saidas_detalhe: flows.outflowChildren.map((child) => ({
      item: child.name,
      valor: money(child.cents),
    })),
    gastos_do_mes_total: money(spending.reduce((sum, item) => sum + item.cents, 0)),
    gastos_por_categoria,
    maiores_lojas: topBy(
      spending,
      (item) => item.row.merchant_name ?? item.row.description,
      (item) => item.cents,
      8,
    ),
  });
}

async function compareMonths(ctx: Context, input: z.infer<typeof compareSchema>): Promise<string> {
  const monthB = validMonth(ctx, input.mes_b);
  const monthA = /^\d{4}-\d{2}$/u.test(input.mes_a) ? input.mes_a : addMonths(monthB, -1);
  const [a, b] = await Promise.all([monthData(ctx, monthA), monthData(ctx, monthB)]);
  const sumA = summaryOf(a, ctx).flows;
  const sumB = summaryOf(b, ctx).flows;
  const names = new Set([
    ...sumA.monthCategories.map((category) => category.id),
    ...sumB.monthCategories.map((category) => category.id),
  ]);
  const centsOf = (list: typeof sumA.monthCategories, id: string): number =>
    list.find((category) => category.id === id)?.cents ?? 0;
  return JSON.stringify({
    observacao:
      monthB === monthOf(ctx.today)
        ? `${monthB} ainda está em andamento (até ${ctx.today}).`
        : null,
    meses: [monthA, monthB],
    entrou: [money(sumA.inCents), money(sumB.inCents)],
    saiu: [money(sumA.outCents), money(sumB.outCents)],
    gastos_por_categoria: Array.from(names)
      .map((id) => ({
        categoria: categoryName(id),
        antes: centsOf(sumA.monthCategories, id),
        depois: centsOf(sumB.monthCategories, id),
      }))
      .toSorted((x, y) => Math.abs(y.depois - y.antes) - Math.abs(x.depois - x.antes))
      .map((row) => ({
        categoria: row.categoria,
        [monthA]: money(row.antes),
        [monthB]: money(row.depois),
        diferenca: money(row.depois - row.antes),
      })),
  });
}

async function spendingDetail(ctx: Context, input: z.infer<typeof detailSchema>): Promise<string> {
  const month = validMonth(ctx, input.mes);
  const data = await monthData(ctx, month);
  const store = input.loja.trim().toLowerCase();
  const items = spendingOf(data).filter(
    (item) =>
      (!isCategoryId(input.categoria) || item.category === input.categoria) &&
      (store === "" ||
        `${item.row.merchant_name ?? ""} ${item.row.description}`.toLowerCase().includes(store)),
  );
  return JSON.stringify({
    mes: month,
    categoria: isCategoryId(input.categoria) ? categoryName(input.categoria) : "todas",
    total: money(items.reduce((sum, item) => sum + item.cents, 0)),
    quantidade: items.length,
    maiores_lojas: topBy(
      items,
      (item) => item.row.merchant_name ?? item.row.description,
      (item) => item.cents,
      10,
    ),
    maiores_lancamentos: items
      .toSorted((x, y) => y.cents - x.cents)
      .slice(0, 15)
      .map((item) => ({
        data: item.row.local_date,
        descricao: item.row.merchant_name ?? item.row.description,
        valor: money(item.cents),
        categoria: categoryName(item.category),
      })),
  });
}

function merchantKey(row: TransactionRow): string {
  return (row.merchant_name ?? row.description)
    .toLowerCase()
    .replaceAll(/\d+/gu, "")
    .replaceAll(/[^a-zà-ú ]/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();
}

const RECURRING_MONTHS = 4;
const MIN_MONTHS = 3;

async function recurring(ctx: Context): Promise<string> {
  const months = Array.from({ length: RECURRING_MONTHS }, (_, index) =>
    addMonths(monthOf(ctx.today), index - (RECURRING_MONTHS - 1)),
  );
  const all = await Promise.all(months.map((month) => monthData(ctx, month)));
  const groups = new Map<
    string,
    { name: string; months: Set<string>; cents: Array<number>; last: string }
  >();
  for (const data of all) {
    for (const item of spendingOf(data)) {
      if (item.cents <= 0 || (item.row.total_installments ?? 0) > 1) {
        continue;
      }
      const key = merchantKey(item.row);
      if (key === "") {
        continue;
      }
      const group = groups.get(key) ?? {
        name: item.row.merchant_name ?? item.row.description,
        months: new Set<string>(),
        cents: [],
        last: "",
      };
      group.months.add(data.month);
      group.cents.push(item.cents);
      group.last = item.row.local_date > group.last ? item.row.local_date : group.last;
      groups.set(key, group);
    }
  }
  const list = Array.from(groups.values())
    .filter((group) => group.months.size >= MIN_MONTHS)
    .map((group) => {
      const perMonth = group.cents.reduce((sum, cents) => sum + cents, 0) / group.months.size;
      return { group, perMonth };
    })
    .toSorted((x, y) => y.perMonth - x.perMonth);
  return JSON.stringify({
    meses_analisados: months,
    recorrentes: list.map(({ group, perMonth }) => ({
      nome: group.name,
      meses_em_que_apareceu: group.months.size,
      media_por_mes: money(Math.round(perMonth)),
      ultimo_lancamento: group.last,
    })),
    total_medio_por_mes: money(Math.round(list.reduce((sum, item) => sum + item.perMonth, 0))),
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
      .limit(5000),
  ]);
  const cards = accounts.map((account) => {
    const all = (txRows ?? []).filter((tx) => tx.account_id === account.id);
    const cardTx = all.map((tx) => toCardTx(tx));
    const bills: ReadonlyArray<Bill> = withClosingDates(
      (billRows ?? [])
        .filter((bill) => bill.account_id === account.id)
        .map((bill) => ({
          id: bill.id,
          dueDate: bill.due_date,
          closingDate: bill.closing_date,
          totalCents: bill.total_cents,
          paid: bill.paid,
        })),
      cardTx,
    );
    const own = all.filter((tx) => tx.local_date <= ctx.today);
    const dates = nextDates(bills, ctx.today, null);
    const last = lastClosedBill(bills, ctx.today);
    const lastClosing = last === null ? null : inferClosingDate(last);
    const openTx = own.filter(
      (tx) =>
        !tx.is_card_payment &&
        tx.amount_cents > 0 &&
        (lastClosing === null || tx.local_date > lastClosing),
    );
    const postedCents = openBillCents(cardTx, bills, ctx.today, dates.closing);
    const expectedCents = expectedInstallmentsCents(cardTx, bills, ctx.today);
    const openCents = postedCents + expectedCents;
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
        situacao: shown.status === "aberta" ? "aberta (previsão)" : shown.status,
        ja_lancado_pelo_banco: shown.status === "aberta" ? money(postedCents) : null,
        parcelas_que_entram_no_fechamento: shown.status === "aberta" ? money(expectedCents) : null,
      },
      lancamentos_ate:
        own
          .map((tx) => tx.local_date)
          .toSorted()
          .at(-1) ?? null,
      proximas_parcelas: futureInstallments(cardTx, monthOf(ctx.today), 3)
        .filter((month) => month.cents > 0)
        .map((month) => ({ mes: month.month, valor: money(month.cents) })),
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
export function runTool(
  ctx: Context,
  call: Anthropic.Beta.BetaToolUseBlock,
): Promise<string> | string {
  const input = call.input;
  switch (call.name) {
    case "resumo_do_mes": {
      const parsed = monthSchema.safeParse(input);
      return parsed.success ? monthSummary(ctx, parsed.data.mes) : "Entrada inválida.";
    }
    case "comparar_meses": {
      const parsed = compareSchema.safeParse(input);
      return parsed.success ? compareMonths(ctx, parsed.data) : "Entrada inválida.";
    }
    case "gastos_detalhados": {
      const parsed = detailSchema.safeParse(input);
      return parsed.success ? spendingDetail(ctx, parsed.data) : "Entrada inválida.";
    }
    case "gastos_recorrentes":
      return recurring(ctx);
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
  const effort = ANALYSIS.test(text) ? "high" : "medium";
  const messages: Array<Anthropic.Beta.BetaMessageParam> = history.map((turn) => ({
    role: turn.role,
    content: turn.content,
  }));
  const start = async (): Promise<void> => {
    messages.push({ role: "user", content: `${await contextOf(ctx)}\n\n${text}` });
  };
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
      thinking: { type: "adaptive" },
      output_config: { effort },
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
  return start().then(() => step(0));
}

// Pergunta que pede análise (planejar, decidir, comparar): a Julia pensa mais antes de responder.
const ANALYSIS =
  /consigo|devo|vale a pena|planej|econom|guardar|poupar|quitar|reserva|meta|comparar|compara|por que|porque|analis|melhor|pior|cortar|reduzir|sobrar|dívida|divida|orçamento|orcamento|resum|tend[eê]ncia|evolu|onde (estou|mais)|maiores|explica/iu;

// O que a Julia já sabe ao começar: nome, data e cada banco conectado com a última atualização.
async function contextOf(ctx: Context): Promise<string> {
  const [{ data: profile }, { data: items }, accounts] = await Promise.all([
    ctx.admin.from("profiles").select("display_name").eq("user_id", ctx.userId).maybeSingle(),
    ctx.admin
      .from("pluggy_items")
      .select("id, connector_name, status, last_updated_at")
      .eq("user_id", ctx.userId),
    accountsOf(ctx),
  ]);
  const banks = (items ?? []).map((item) => {
    const names = accounts
      .filter((account) => account.item_id === item.id)
      .map((account) =>
        `${account.type === "CREDIT" ? "cartão" : "conta"} ${account.name ?? ""} ${account.number_last4 ?? ""}`.trim(),
      );
    return `- ${item.connector_name ?? "Banco"} (${item.status ?? "?"}, atualizado em ${item.last_updated_at?.slice(0, 16).replace("T", " ") ?? "nunca"}): ${names.join("; ") || "sem contas"}`;
  });
  return [
    "[Contexto do sistema]",
    `Hoje é ${ctx.today}. Pessoa: ${profile?.display_name ?? "sem nome"}.`,
    banks.length === 0
      ? "Nenhum banco conectado ainda."
      : `Bancos conectados:\n${banks.join("\n")}`,
    "[Mensagem da pessoa]",
  ].join("\n");
}
