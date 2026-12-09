import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";

import { BackBar } from "@/components/app/chrome";
import { AccountsCard, CardDrawer, CardsCard } from "@/components/app/overview-cards";
import { TransactionDrawer } from "@/components/app/transaction-row";
import { useFeatures, useFinance } from "@/hooks/use-finance";
import type { CardSummary } from "@/lib/finance/analysis";
import type { Transaction } from "@/lib/finance/transactions";
import { isFeatureVisible } from "@/lib/shortcuts";

export const Route = createFileRoute("/_authenticated/cartoes")({
  head: () => ({
    meta: [
      { title: "Cartões e contas — Prumo" },
      { name: "description", content: "Faturas, limites e o saldo de cada conta." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Cards,
});

function Cards() {
  const finance = useFinance();
  const features = useFeatures();
  const [card, setCard] = useState<CardSummary | null>(null);
  const [opened, setOpened] = useState<Transaction | null>(null);
  return (
    <>
      <BackBar to="/inicio" label="Início" />
      <h1 className="px-5 pb-4 text-[28px] leading-[34px] font-semibold">Cartões e contas</h1>
      <div className="grid gap-4">
        {isFeatureVisible(features, "cartoes") ? (
          <CardsCard cards={finance.cards} hidden={false} onOpen={setCard} />
        ) : null}
        {isFeatureVisible(features, "contas") ? (
          <AccountsCard banks={finance.banks} hidden={false} />
        ) : null}
      </div>
      <CardDrawer
        card={card}
        onClose={() => {
          setCard(null);
        }}
        onOpenEntry={(entry) => {
          setCard(null);
          setOpened(entry);
        }}
      />
      <TransactionDrawer
        entry={opened}
        onClose={() => {
          setOpened(null);
        }}
      />
    </>
  );
}
