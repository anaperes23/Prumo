import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { useMemo } from "react";

import { profileOptions } from "@/lib/account";
import {
  categoriesOptions,
  cutChoicesOptions,
  featureFlagsOptions,
  goalsOptions,
  notesOptions,
  statementEntriesOptions,
  statementUploadsOptions,
} from "@/lib/features";
import type { CardSummary } from "@/lib/finance/analysis";
import { cardSummary } from "@/lib/finance/analysis";
import type { ConnectedBank } from "@/lib/finance/banks";
import { connectedBanks } from "@/lib/finance/banks";
import type { Cut, CutPlan, Subscription } from "@/lib/finance/cuts";
import { cutsFor, planCuts, subscriptionsOf } from "@/lib/finance/cuts";
import type { LimitDetail } from "@/lib/finance/daily-limit";
import { limitFor } from "@/lib/finance/daily-limit";
import { reservedFor } from "@/lib/finance/goals";
import { lastFullMonth } from "@/lib/finance/groups";
import type { Outlook } from "@/lib/finance/outlook";
import { dailyPace, outlookFor, outlookWith, paceWithSaving } from "@/lib/finance/outlook";
import {
  applyCategories,
  markRecurring,
  notedSpending,
  sortEntries,
  toTransactions,
  withoutPaidInvoices,
} from "@/lib/finance/statements";
import type { Transaction } from "@/lib/finance/transactions";
import { toIsoDate } from "@/lib/format";
import type { FeatureFlags } from "@/lib/shortcuts";
import { useAccounts, useTransactions } from "@/hooks/use-accounts";
import { liveFinance } from "@/lib/finance/live";

const signedInRoute = getRouteApi("/_authenticated");

export interface Account {
  readonly userId: string;
  readonly email: string;
}

export function useAccount(): Account {
  const { userId, email } = signedInRoute.useRouteContext();
  return { userId, email };
}

// The switches the management panel controls, refreshed whenever the app comes back to the front.
export function useFeatures(): FeatureFlags {
  const { data } = useSuspenseQuery(featureFlagsOptions());
  return data;
}

export interface Finance {
  readonly today: Date;
  // The banks of the files the person sent; nothing else is ever connected.
  readonly codes: ReadonlyArray<string>;
  readonly banks: ReadonlyArray<ConnectedBank>;
  readonly entries: ReadonlyArray<Transaction>;
  readonly cards: ReadonlyArray<CardSummary>;
}

// Every number of the account, read only from the statements and invoices the person sent and
// from what they asked the assistant to write down.
export function useFinance(): Finance {
  const { userId } = useAccount();
  const { data: uploads } = useSuspenseQuery(statementUploadsOptions(userId));
  const { data: corrections } = useSuspenseQuery(categoriesOptions(userId));
  const { data: uploaded } = useSuspenseQuery(statementEntriesOptions(userId));
  const { data: notes } = useSuspenseQuery(notesOptions(userId));
  const { data: newAccounts } = useAccounts(userId);
  const { data: newTransactions } = useTransactions(userId);
  return useMemo(() => {
    const today = new Date();
    const todayIso = toIsoDate(today);
    const banks = connectedBanks(uploads);
    const kinds = new Map(uploads.map((upload) => [upload.id, upload.kind]));
    const corrected = applyCategories(
      sortEntries(
        [
          ...toTransactions(uploaded, kinds),
          ...(banks.length > 0 ? notedSpending(notes, todayIso) : []),
        ],
        todayIso,
      ),
      new Map(corrections.map((row) => [row.merchant, row.category])),
    );
    const entries = markRecurring(
      withoutPaidInvoices(
        corrected,
        uploads.some((upload) => upload.kind === "fatura"),
      ),
    );
    if (newAccounts.length > 0) {
      const live = liveFinance(newAccounts, newTransactions, today);
      const combined = markRecurring(
        withoutPaidInvoices(
          [...live.entries, ...notedSpending(notes, todayIso)],
          live.cards.length > 0,
        ),
      );
      return {
        today,
        codes: live.banks.map((bank) => bank.code),
        banks: live.banks,
        entries: combined,
        cards: live.cards,
      };
    }
    return {
      today,
      codes: banks.map((bank) => bank.code),
      banks,
      entries,
      cards: banks.flatMap((bank) =>
        bank.card === null ? [] : [cardSummary(bank, bank.card, entries, today)],
      ),
    };
  }, [uploads, corrections, uploaded, notes, newAccounts, newTransactions]);
}

// Today's spending limit, from the statement, the goals and what the person told the assistant.
export function useLimit(finance: Finance): LimitDetail {
  const { userId } = useAccount();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const { data: goals } = useSuspenseQuery(goalsOptions(userId));
  return useMemo(
    () =>
      limitFor({
        banks: finance.banks,
        entries: finance.entries,
        cards: finance.cards,
        today: finance.today,
        incomeDay: profile.income_day,
        reserved: reservedFor(goals, profile.monthly_reserve),
        fixedAmount: profile.fixed_daily_limit,
      }),
    [finance, goals, profile.income_day, profile.monthly_reserve, profile.fixed_daily_limit],
  );
}

export interface Plan extends CutPlan {
  // The last month that is over: the one the suggestions are read from.
  readonly monthKey: string;
  readonly cuts: ReadonlyArray<Cut>;
  readonly subscriptions: ReadonlyArray<Subscription>;
  // Where the money goes at today's pace, and with the cuts in the plan.
  readonly outlook: Outlook;
  readonly plannedOutlook: Outlook;
}

// Where there is room to save and how far the money goes, with the person's choices applied.
export function usePlan(finance: Finance, limit: LimitDetail): Plan {
  const { userId } = useAccount();
  const { data: choices } = useSuspenseQuery(cutChoicesOptions(userId));
  return useMemo(() => {
    const monthKey = lastFullMonth(finance.today);
    const cuts = cutsFor(finance.entries, monthKey);
    const plan = planCuts(cuts, choices);
    const outlook = outlookFor(limit, dailyPace(finance.entries, finance.today), finance.today);
    return {
      ...plan,
      monthKey,
      cuts,
      subscriptions: subscriptionsOf(finance.entries, monthKey),
      outlook,
      plannedOutlook: outlookWith(
        outlook.free,
        outlook.days,
        paceWithSaving(outlook.pace, plan.plannedSaving),
        finance.today,
      ),
    };
  }, [finance, limit, choices]);
}
