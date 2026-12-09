import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAccount } from "@/hooks/use-finance";
import { supabase } from "@/integrations/supabase/client";
import { check, cutChoicesOptions } from "@/lib/features";
import type { ChoiceStatus } from "@/lib/finance/cuts";

export interface ChoiceChange {
  readonly code: string;
  // Null takes the suggestion back to how it started.
  readonly status: ChoiceStatus | null;
}

export interface Choices {
  readonly choose: (change: ChoiceChange) => void;
  readonly pending: boolean;
}

// Puts a cut in the plan, dismisses it, or clears the choice.
export function useChoices(onDone?: () => void): Choices {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (change: ChoiceChange) => {
      if (change.status === null) {
        const { error } = await supabase
          .from("cut_choices")
          .delete()
          .eq("user_id", userId)
          .eq("code", change.code);
        check(error);
        return;
      }
      const { error } = await supabase
        .from("cut_choices")
        .upsert(
          { user_id: userId, code: change.code, status: change.status },
          { onConflict: "user_id,code" },
        );
      check(error);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cutChoicesOptions(userId).queryKey });
      onDone?.();
    },
    onError: () => {
      toast.error("Não foi possível salvar essa escolha. Tente de novo.");
    },
  });
  return { choose: mutation.mutate, pending: mutation.isPending };
}
