import { createFileRoute } from "@tanstack/react-router";
import { ArrowDownLeft, ArrowUpRight, CreditCard, Search, TrendingUp } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import type { ReactElement } from "react";

import { BackBar, Empty, Glass, Label } from "@/components/prumo/ui";
import type { ActivityFilter, ActivityKind } from "@/lib/core/activity";
import {
  ACTIVITY_FILTERS,
  activityKind,
  isActivityFilter,
  matchesFilter,
  matchesSearch,
  signedCents,
} from "@/lib/core/activity";
import { categoryName } from "@/lib/core/categories";
import { addDays, todayInSaoPaulo } from "@/lib/core/dates";
import { formatSignedCents, HIDDEN_VALUE } from "@/lib/core/money";
import { useApp } from "@/lib/data/app-context";
import type { Activity } from "@/lib/data/views";
import { shortDate, useActivities } from "@/lib/data/views";
import { cn } from "@/lib/utils";

const searchSchema = z.object({ tipo: z.string().max(20).optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/atividades")({
  validateSearch: (search): Search => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({ meta: [{ title: "Atividades — Prumo" }] }),
  component: Activities,
});

const ICONS: Readonly<Record<ActivityKind, typeof ArrowDownLeft>> = {
  entrada: ArrowDownLeft,
  saida: ArrowUpRight,
  pagamento: CreditCard,
  investimento: TrendingUp,
};

function dayTitle(date: string, today: string): string {
  if (date === today) {
    return "Hoje";
  }
  if (date === addDays(today, -1)) {
    return "Ontem";
  }
  return shortDate(date);
}

function Activities(): ReactElement {
  const app = useApp();
  const all = useActivities();
  const { tipo } = Route.useSearch();
  const navigate = Route.useNavigate();
  const filter: ActivityFilter = tipo !== undefined && isActivityFilter(tipo) ? tipo : "todas";
  const [search, setSearch] = useState("");
  const today = todayInSaoPaulo();
  const shown = all.filter((entry) => matchesFilter(entry, filter) && matchesSearch(entry, search));
  const days = Array.from(new Set(shown.map((entry) => entry.date)));

  return (
    <div className="flex flex-col gap-3">
      <BackBar title="Atividades" to="/inicio" />
      <div className="flex flex-col gap-3 px-4">
        <label className="glass flex h-12 items-center gap-2 rounded-full px-4">
          <Search aria-hidden="true" className="size-4 text-suave" />
          <span className="sr-only">Buscar</span>
          <input
            type="search"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
            placeholder="Buscar por nome, valor ou banco"
            className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-suave"
          />
        </label>
        <div role="group" aria-label="Filtros" className="no-scrollbar flex gap-2 overflow-x-auto">
          {ACTIVITY_FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={entry.id === filter}
              onClick={() => {
                void navigate({
                  search: entry.id === "todas" ? {} : { tipo: entry.id },
                  replace: true,
                });
              }}
              className={cn(
                "h-10 shrink-0 cursor-pointer rounded-full px-4 text-[13px]",
                entry.id === filter ? "bg-lima font-semibold text-tinta" : "border border-white/30",
              )}
            >
              {entry.name}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <Empty
            title="Nada por aqui"
            text="Nenhuma movimentação com esse filtro nos últimos 90 dias."
          />
        ) : null}
        {days.map((day) => (
          <section key={day} className="flex flex-col gap-2">
            <h2 className="px-1 text-[13px] font-semibold text-suave">{dayTitle(day, today)}</h2>
            <Glass className="flex flex-col py-1">
              {shown
                .filter((entry) => entry.date === day)
                .map((entry) => (
                  <Row key={entry.id} entry={entry} hidden={app.hidden} />
                ))}
            </Glass>
          </section>
        ))}
      </div>
    </div>
  );
}

function Row({ entry, hidden }: Readonly<{ entry: Activity; hidden: boolean }>): ReactElement {
  const kind = activityKind(entry);
  const Icon = ICONS[kind];
  const cents = signedCents(entry);
  return (
    <div className="flex items-center gap-3 border-b border-white/10 py-3 last:border-b-0">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-white/10"
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">
          {entry.merchantName ?? entry.description}
        </div>
        <Label className="truncate">
          {categoryName(entry.categoryId)} · {entry.bankName}
        </Label>
      </div>
      <span className={cn("money text-sm font-semibold", cents > 0 ? "text-lima" : "text-coral")}>
        {hidden ? HIDDEN_VALUE : formatSignedCents(cents)}
      </span>
    </div>
  );
}
