import { supabase } from "@/integrations/supabase/client";
import { trackedPath } from "@/lib/panel-rules";

const VISITOR_KEY = "prumo:visitor";

// A random id kept on this device, so visits before sign-in can be counted without knowing who it is.
function visitorId(): string {
  try {
    const stored = window.localStorage.getItem(VISITOR_KEY);
    if (stored !== null && stored.length >= 8 && stored.length <= 64) {
      return stored;
    }
    const created = crypto.randomUUID();
    window.localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

// Records one screen opening for the management panel. A failure never disturbs the screen.
export async function recordVisit(path: string): Promise<void> {
  const tracked = trackedPath(path);
  if (tracked === null) {
    return;
  }
  try {
    const { data } = await supabase.auth.getSession();
    await supabase.from("app_visits").insert({
      path: tracked,
      visitor_id: visitorId(),
      user_id: data.session?.user.id ?? null,
    });
  } catch {
    // Offline or blocked storage: the visit is simply not counted.
  }
}
