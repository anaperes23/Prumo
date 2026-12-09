/* file restored with filter change: .filter((card) => card.open) */
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Link2, Settings2 } from "lucide-react";
import type { ReactElement } from "react";
import { useState } from "react";
import { z } from "zod";

import { SecretaryAvatar } from "@/components/app/bits";
import { Amount, AskBar, Caps, CARD, Hero, PILL, TopBar } from "@/components/app/chrome";
import { ConnectBanks } from "@/components/app/connect-banks";
import { LimitSettings } from "@/components/app/limit-settings";
import { useAccount, useFeatures, useFinance, useLimit, usePlan } from "@/hooks/use-finance";
import { useSwap } from "@/hooks/use-swap";
import { profileOptions } from "@/lib/account";
import { shiftMonth } from "@/lib/finance/analysis";
import type { LimitDetail, Scheduled } from "@/lib/finance/daily-limit";
import { biggestGroupRise, groupTotals } from "@/lib/finance/groups";
import type { Note, Outlook } from "@/lib/finance/outlook";
import { buildNotes } from "@/lib/finance/outlook";
import {
  formatDay,
  formatMoney,
  formatMonthName,
  formatReais,
  formatShortDay,
  formatWhole,
  fromIsoDate,
} from "@/lib/format";
import { ofSecretary, readSecretary } from "@/lib/secretary";
import type { FeatureCode } from "@/lib/shortcuts";
import { isFeatureVisible } from "@/lib/shortcuts";

const searchSchema = z.object({ conectar: z.string().optional() });
type Search = z.infer<typeof searchSchema>;

export const Route = createFileRoute("/_authenticated/inicio")({
  validateSearch: (raw): Search => {
    const parsed = searchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  component: Home,
});

function Home() {
  const { userId } = useAccount();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const finance = useFinance();
  const features = useFeatures();
  const shows = (code: FeatureCode): boolean => isFeatureVisible(features, code);
  const limit = useLimit(finance);
  const plan = usePlan(finance, limit);
  const swap = useSwap();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [calculation, setCalculation] = useState(false);
  const [configuring, setConfiguring] = useState(false);

  function setConnecting(mode: string | undefined): void {
    void navigate({ to: ".", search: { conectar: mode }, replace: true, resetScroll: false });
  }

  const secretary = readSecretary(profile.secretary);
  const balance = finance.banks.reduce((sum, bank) => sum + bank.balance, 0);
  const connected = finance.banks.length > 0;
  const nextIncome = formatShortDay(limit.nextIncome);
  const openInvoices = finance.cards
    .filter((card) => card.open)
    .toSorted((first, second) => (first.dueDate ?? "").localeCompare(second.dueDate ?? ""));
  const nextDue = openInvoices.find((card) => card.dueDate !== null)?.dueDate ?? null;
  const invoiceTotal = openInvoices.reduce((sum, card) => sum + card.invoice, 0);
  const accountCount = finance.banks.filter((bank) => bank.hasAccount).length;
  const cardCount = finance.cards.length;

  return (
    <>
      <TopBar />
      {connected ? (
        <Hero className="pt-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px]">Seu saldo</span>
          </div>
          <p><Amount value={formatWhole(Math.round(balance))} /></p>
        </Hero>
      ) : null}
      <main className="grid gap-2.5 px-5 pt-3">
        {connected ? (
          <div className="grid gap-2">
            {shows("cartoes") && cardCount > 0 ? (
              <Link to="/cartoes" className="rounded-card border border-border bg-card p-3.5 shadow-soft">
                <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">Faturas</span>
                <span className="money mt-1 block text-[22px] leading-tight font-semibold">
                  {formatReais(Math.round(invoiceTotal))}
                </span>
                <span className="mt-1 block text-[13px] text-muted-foreground">
                  {openInvoices.length === 0
                    ? "nenhuma fatura aberta"
                    : nextDue === null
                      ? "vencimento não informado"
                      : `próxima vence ${formatShortDay(nextDue)}`}
                </span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </main>
      <ConnectBanks
        key={search.conectar ?? "fechado"}
        open={search.conectar !== undefined}
        onOpenChange={(open) => {
          setConnecting(open ? (search.conectar ?? "banco") : undefined);
        }}
      />
      <LimitSettings
        open={configuring}
        fixed={limit.fixed}
        amount={limit.limit.amount}
        onOpenChange={setConfiguring}
      />
    </>
  );
}
