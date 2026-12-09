import { useSuspenseQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { useAccount, useFeatures } from "@/hooks/use-finance";
import { profileOptions } from "@/lib/account";
import type { Loan, RankedOffer, SwapStage } from "@/lib/finance/loans";
import { installmentFor, loanFor, rankOffers, swapStage } from "@/lib/finance/loans";
import { isFeatureVisible } from "@/lib/shortcuts";

export interface Swap {
  readonly loan: Loan;
  readonly installment: number;
  readonly offers: ReadonlyArray<RankedOffer>;
  // The offer the person picked, or the cheapest one while none was picked.
  readonly chosen: RankedOffer;
  readonly stage: SwapStage;
  readonly openedAt: string | null;
}

// The loan swap, when it applies: a loan of the person is known, the feature is on, the person
// did not hide the offers and at least one offer is cheaper.
export function useSwap(): Swap | null {
  const { userId } = useAccount();
  const features = useFeatures();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  return useMemo(() => {
    const loan = loanFor();
    if (loan === null || profile.loan_swap_hidden || !isFeatureVisible(features, "troca")) {
      return null;
    }
    const offers = rankOffers(loan);
    const [cheapest] = offers;
    if (cheapest === undefined) {
      return null;
    }
    const picked = offers.find((offer) => offer.code === profile.loan_swap_offer);
    return {
      loan,
      installment: installmentFor(loan.balance, loan.monthlyRate, loan.installments),
      offers,
      chosen: picked ?? cheapest,
      stage: swapStage({
        offerCode: picked?.code ?? null,
        openedAt: profile.loan_swap_opened_at,
        acceptedAt: profile.loan_swap_accepted_at,
      }),
      openedAt: profile.loan_swap_opened_at,
    };
  }, [features, profile]);
}
