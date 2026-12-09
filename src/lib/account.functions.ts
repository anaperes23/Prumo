import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { deleteUser } from "@/lib/admin-panel.server";

// Removes the signed-in person's account and everything stored for it.
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ deleted: boolean }> => {
    await deleteUser(context.userId);
    return { deleted: true };
  });
