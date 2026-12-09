import { isSpending, monthKeyOf, shiftMonth, sumAmounts } from "@/lib/finance/analysis";
import type { Group } from "@/lib/finance/groups";
import { inMonth } from "@/lib/finance/groups";
import type { Transaction } from "@/lib/finance/transactions";
import { formatMoney, formatMonthName, formatReais } from "@/lib/format";

const SUBSCRIPTION_CATEGORIES: ReadonlySet<string> = new Set(["Assinaturas", "Academia"]);
const VIDEO_SERVICES: ReadonlyArray<string> = [
  "netflix",
  "max",
  "hbo",
  "prime video",
  "disney",
  "globoplay",
  "apple tv",
  "paramount",
  "star+",
];
const RIDE_APPS: ReadonlyArray<string> = ["uber", "99", "cabify", "indrive"];
// A price counts as "subiu" when it is at least 3% above the month before.
const RAISE_FACTOR = 1.03;
// A ride up to this amount counts as a short one.
export const SHORT_RIDE = 20;
const MINIMUM_ORDERS = 3;
const MINIMUM_RIDES = 4;
const ORDERS_SHARE = 3;

export type TagCode = "repetida" | "nova" | "subiu";

export interface Tag {
  readonly code: TagCode;
  readonly label: string;
}

export interface Subscription {
  readonly merchant: string;
  readonly category: string;
  readonly amount: number;
  readonly video: boolean;
  readonly tags: ReadonlyArray<Tag>;
}

function isVideo(merchant: string): boolean {
  const name = merchant.toLowerCase();
  return VIDEO_SERVICES.some((service) => name === service || name.startsWith(`${service} `));
}

function isSubscription(entry: Transaction): boolean {
  return isSpending(entry) && SUBSCRIPTION_CATEGORIES.has(entry.category);
}

// What the person pays every month, with what stands out about each charge:
// "Repetida" (two or more video services), "Cobrança nova" (first seen this month, with older
// history to compare) and "Subiu" (3% or more above the month before).
export function subscriptionsOf(
  entries: ReadonlyArray<Transaction>,
  monthKey: string,
): Array<Subscription> {
  const all = entries.filter((entry) => isSubscription(entry));
  const month = all.filter((entry) => monthKeyOf(entry.date) === monthKey);
  const before = shiftMonth(monthKey, -1);
  const hasHistory = entries.some((entry) => monthKeyOf(entry.date) < before);
  const names = [...new Set(month.map((entry) => entry.merchant))];
  const videos = names.filter((name) => isVideo(name)).length;
  return names
    .map((merchant): Subscription => {
      const own = all.filter((entry) => entry.merchant === merchant);
      const amount = sumAmounts(own.filter((entry) => monthKeyOf(entry.date) === monthKey));
      const previous = sumAmounts(own.filter((entry) => monthKeyOf(entry.date) === before));
      const older = own.some((entry) => monthKeyOf(entry.date) < before);
      const tags: Array<Tag> = [];
      if (isVideo(merchant) && videos > 1) {
        tags.push({ code: "repetida", label: "Repetida" });
      }
      if (hasHistory && !older && previous === 0) {
        tags.push({ code: "nova", label: "Cobrança nova" });
      }
      if (previous > 0 && amount >= previous * RAISE_FACTOR) {
        const percent = Math.round(((amount - previous) / previous) * 100);
        tags.push({ code: "subiu", label: `Subiu ${String(percent)}%` });
      }
      const category = own.at(0)?.category ?? "Assinaturas";
      return { merchant, category, amount, video: isVideo(merchant), tags };
    })
    .toSorted((first, second) => second.amount - first.amount);
}

export function subscriptionsTotal(subscriptions: ReadonlyArray<Subscription>): number {
  return Math.round(subscriptions.reduce((sum, item) => sum + item.amount * 100, 0)) / 100;
}

export interface Fact {
  readonly label: string;
  readonly value: string;
}

export interface Cut {
  readonly code: string;
  readonly name: string;
  readonly detail: string;
  // Reais per month this cut leaves.
  readonly saving: number;
  // Completes "… R$ X a mais no seu mês."
  readonly lead: string;
  readonly facts: ReadonlyArray<Fact>;
  // Where the purchases behind the cut can be seen.
  readonly group: Group | null;
}

function toTen(value: number): number {
  return Math.round(value / 10) * 10;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? `1 ${one}` : `${String(count)} ${many}`;
}

// A third fewer orders, at the average price of an order, rounded to R$ 10.
function deliveryCut(month: ReadonlyArray<Transaction>, monthName: string): Array<Cut> {
  const orders = month.filter((entry) => entry.category === "Delivery");
  if (orders.length < MINIMUM_ORDERS) {
    return [];
  }
  const total = sumAmounts(orders);
  const average = total / orders.length;
  const fewer = Math.max(1, Math.round(orders.length / ORDERS_SHARE));
  return [
    {
      code: "delivery",
      name: "Delivery",
      detail: `${plural(orders.length, "pedido", "pedidos")} · ${formatMoney(total)}`,
      saving: toTen(fewer * average),
      lead: `${plural(fewer, "pedido", "pedidos")} a menos por mês ${fewer === 1 ? "deixa" : "deixam"}`,
      facts: [
        { label: `Pedidos em ${monthName}`, value: String(orders.length) },
        { label: "Total gasto", value: formatMoney(total) },
        { label: "Valor médio por pedido", value: formatReais(Math.round(average)) },
      ],
      group: "Delivery",
    },
  ];
}

// The statement shows the charge, not the use: the whole monthly fee, in whole reais.
function gymCut(subscriptions: ReadonlyArray<Subscription>): Array<Cut> {
  return subscriptions
    .filter((item) => item.category === "Academia")
    .slice(0, 1)
    .map((item) => ({
      code: "academia",
      name: "Academia",
      detail: "Você ainda usa?",
      saving: Math.round(item.amount),
      lead: "Se você não usa mais, cancelar a academia deixa",
      facts: [
        { label: "Cobrança", value: item.merchant },
        { label: "Valor por mês", value: formatMoney(item.amount) },
      ],
      group: "Assinaturas",
    }));
}

// The short rides of the month, rounded to R$ 10.
function ridesCut(month: ReadonlyArray<Transaction>, monthName: string): Array<Cut> {
  const rides = month.filter((entry) => {
    const name = entry.merchant.toLowerCase();
    return entry.category === "Transporte" && RIDE_APPS.some((app) => name.startsWith(app));
  });
  const short = rides.filter((entry) => entry.amount <= SHORT_RIDE);
  if (rides.length < MINIMUM_RIDES || short.length === 0) {
    return [];
  }
  const limit = formatReais(SHORT_RIDE);
  return [
    {
      code: "corridas",
      name: "Corridas de app",
      detail: `${plural(rides.length, "corrida", "corridas")} · ${String(short.length)} de até ${limit}`,
      saving: toTen(sumAmounts(short)),
      lead: "Fazer as corridas curtas de outro jeito deixa",
      facts: [
        { label: `Corridas em ${monthName}`, value: String(rides.length) },
        { label: "Total gasto", value: formatMoney(sumAmounts(rides)) },
        { label: `Corridas de até ${limit}`, value: String(short.length) },
        { label: "Soma das corridas curtas", value: formatMoney(sumAmounts(short)) },
      ],
      group: "Transporte",
    },
  ];
}

// With two or more video services, one fewer: the second most expensive, in whole reais.
function videoCut(subscriptions: ReadonlyArray<Subscription>): Array<Cut> {
  const videos = subscriptions.filter((item) => item.video);
  const [, second] = videos;
  if (second === undefined) {
    return [];
  }
  const total = subscriptionsTotal(videos);
  return [
    {
      code: "video",
      name: "Serviços de vídeo",
      detail: `${String(videos.length)} assinaturas · ${formatMoney(total)}`,
      saving: Math.round(second.amount),
      lead: "Ficar com um serviço de vídeo a menos deixa",
      facts: [
        ...videos.map((item) => ({ label: item.merchant, value: formatMoney(item.amount) })),
        { label: "Soma por mês", value: formatMoney(total) },
      ],
      group: "Assinaturas",
    },
  ];
}

function feeCut(month: ReadonlyArray<Transaction>): Array<Cut> {
  const fees = month.filter((entry) => entry.category === "Tarifas");
  const [first] = fees;
  if (first === undefined) {
    return [];
  }
  const total = sumAmounts(fees);
  return [
    {
      code: "tarifa",
      name: "Tarifa da conta",
      detail: `${first.description} · ${formatMoney(total)}`,
      saving: Math.round(total),
      lead: "Uma conta sem tarifa deixa",
      facts: [
        { label: "Cobrança", value: first.description },
        { label: "Valor por mês", value: formatMoney(total) },
      ],
      group: null,
    },
  ];
}

function newChargeCut(subscriptions: ReadonlyArray<Subscription>, monthName: string): Array<Cut> {
  return subscriptions
    .filter((item) => !item.video && item.tags.some((tag) => tag.code === "nova"))
    .slice(0, 1)
    .map((item) => ({
      code: "nova",
      name: item.merchant,
      detail: `Cobrança que começou em ${monthName}`,
      saving: Math.round(item.amount),
      lead: `Se foi um teste que virou cobrança, cancelar ${item.merchant} deixa`,
      facts: [
        { label: "Primeira cobrança", value: monthName },
        { label: "Valor por mês", value: formatMoney(item.amount) },
      ],
      group: "Assinaturas",
    }));
}

// Where the month's statement shows room to save, largest first. Fixed rules, no guessing.
export function cutsFor(entries: ReadonlyArray<Transaction>, monthKey: string): Array<Cut> {
  const month = inMonth(entries, monthKey);
  const monthName = formatMonthName(monthKey);
  const subscriptions = subscriptionsOf(entries, monthKey);
  return [
    ...deliveryCut(month, monthName),
    ...gymCut(subscriptions),
    ...ridesCut(month, monthName),
    ...videoCut(subscriptions),
    ...feeCut(month),
    ...newChargeCut(subscriptions, monthName),
  ]
    .filter((cut) => cut.saving > 0)
    .toSorted((first, second) => second.saving - first.saving);
}

export type ChoiceStatus = "plano" | "dispensado";

export interface Choice {
  readonly code: string;
  readonly status: string;
}

export interface CutPlan {
  // Suggestions still on the table: everything the person did not dismiss.
  readonly open: ReadonlyArray<Cut>;
  readonly planned: ReadonlyArray<Cut>;
  readonly possible: number;
  readonly plannedSaving: number;
}

function totalSaving(cuts: ReadonlyArray<Cut>): number {
  return cuts.reduce((sum, cut) => sum + cut.saving, 0);
}

export function planCuts(cuts: ReadonlyArray<Cut>, choices: ReadonlyArray<Choice>): CutPlan {
  const status = new Map(choices.map((choice) => [choice.code, choice.status]));
  const open = cuts.filter((cut) => status.get(cut.code) !== "dispensado");
  const planned = open.filter((cut) => status.get(cut.code) === "plano");
  return { open, planned, possible: totalSaving(open), plannedSaving: totalSaving(planned) };
}
