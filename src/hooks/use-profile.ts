import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useAccount } from "@/hooks/use-finance";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { profileOptions } from "@/lib/account";
import { check } from "@/lib/features";

export interface ProfileUpdate {
  readonly save: (change: TablesUpdate<"profiles">, done?: () => void) => void;
  readonly pending: boolean;
}

// Saves a change to the signed-in person's profile and refreshes what the screens read.
export function useProfileUpdate(): ProfileUpdate {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: async (
      input: Readonly<{ change: TablesUpdate<"profiles">; done: (() => void) | undefined }>,
    ) => {
      const { error } = await supabase.from("profiles").update(input.change).eq("id", userId);
      check(error);
      return input.done;
    },
    onSuccess: async (done) => {
      await queryClient.invalidateQueries({ queryKey: profileOptions(userId).queryKey });
      done?.();
    },
    onError: () => {
      toast.error("Não foi possível salvar. Tente de novo.");
    },
  });
  return {
    save: (change, done) => {
      mutation.mutate({ change, done });
    },
    pending: mutation.isPending,
  };
}
