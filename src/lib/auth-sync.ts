import type { AuthChangeEvent, Session } from "@supabase/supabase-js";

export const EMAIL_CONFIRMATION_PATH = "/confirmar-email";

export function shouldOpenAppAfterAuth(path: string): boolean {
  return path === "/" || path === "/auth";
}

interface AuthSyncOptions {
  readonly readSession: () => Promise<Session | null>;
  readonly refresh: (session: Session | null) => Promise<void>;
  readonly onError: () => void;
}

export interface AuthSync {
  readonly check: () => Promise<void>;
  readonly receive: (event: AuthChangeEvent, session: Session | null) => void;
  readonly stop: () => void;
}

// The auth client already broadcasts sessions between same-origin tabs. Defer
// reads until its callback finishes so we never wait on the auth client's lock.
export function createAuthSync(options: AuthSyncOptions): AuthSync {
  let stopped = false;
  let checking = false;
  let initialized = false;
  let identity: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function apply(session: Session | null, force: boolean): Promise<void> {
    if (stopped) {
      return;
    }
    const nextIdentity = session?.user.id ?? null;
    const changed = initialized && identity !== nextIdentity;
    const initialSignIn = !initialized && session !== null;
    initialized = true;
    identity = nextIdentity;
    if (changed || initialSignIn || force) {
      await options.refresh(session);
    }
  }

  async function check(): Promise<void> {
    if (stopped || checking) {
      return;
    }
    checking = true;
    try {
      await apply(await options.readSession(), false);
    } catch {
      if (!stopped) {
        options.onError();
      }
    } finally {
      checking = false;
    }
  }

  function receive(event: AuthChangeEvent, session: Session | null): void {
    if (
      stopped ||
      (event !== "INITIAL_SESSION" &&
        event !== "SIGNED_IN" &&
        event !== "SIGNED_OUT" &&
        event !== "USER_UPDATED")
    ) {
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      void apply(session, event === "USER_UPDATED").catch(options.onError);
    }, 0);
  }

  function stop(): void {
    stopped = true;
    clearTimeout(timer);
  }

  return { check, receive, stop };
}
