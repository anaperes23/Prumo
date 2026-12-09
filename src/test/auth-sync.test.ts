import type { Session } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createAuthSync, EMAIL_CONFIRMATION_PATH, shouldOpenAppAfterAuth } from "@/lib/auth-sync";

const session: Session = {
  access_token: "test-access",
  refresh_token: "test-refresh",
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: "confirmed-user",
    app_metadata: {},
    user_metadata: {},
    aud: "authenticated",
    created_at: "2026-12-05T00:00:00Z",
  },
};

afterEach(() => {
  vi.useRealTimers();
});

describe("Email confirmation synchronization", () => {
  it("never opens the app from the confirmation link", () => {
    expect(EMAIL_CONFIRMATION_PATH).toBe("/confirmar-email");
    expect(shouldOpenAppAfterAuth("/confirmar-email")).toBe(false);
  });

  it("keeps the current account screen instead of opening the home screen", () => {
    expect(shouldOpenAppAfterAuth("/gastos")).toBe(false);
    expect(shouldOpenAppAfterAuth("/conta")).toBe(false);
    expect(shouldOpenAppAfterAuth("/reset-password")).toBe(false);
    expect(shouldOpenAppAfterAuth("/auth")).toBe(true);
  });

  it("updates an open signed-out screen when another tab signs in", async () => {
    vi.useFakeTimers();
    const refresh = vi.fn<(_: Session | null) => Promise<void>>().mockResolvedValue();
    const sync = createAuthSync({
      readSession: () => Promise.resolve(null),
      refresh,
      onError: vi.fn<() => void>(),
    });
    await sync.check();
    sync.receive("SIGNED_IN", session);
    expect(refresh).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenCalledExactlyOnceWith(session);
    sync.stop();
  });

  it("recovers a missed sign-in when the phone returns to the app", async () => {
    const readSession = vi.fn<() => Promise<Session | null>>().mockResolvedValueOnce(null);
    readSession.mockResolvedValue(session);
    const refresh = vi.fn<(_: Session | null) => Promise<void>>().mockResolvedValue();
    const sync = createAuthSync({ readSession, refresh, onError: vi.fn<() => void>() });
    await sync.check();
    await sync.check();
    expect(refresh).toHaveBeenCalledExactlyOnceWith(session);
    await sync.check();
    expect(refresh).toHaveBeenCalledTimes(1);
    sync.stop();
  });

  it("refreshes on sign-out without repeating sign-in events", async () => {
    vi.useFakeTimers();
    const refresh = vi.fn<(_: Session | null) => Promise<void>>().mockResolvedValue();
    const sync = createAuthSync({
      readSession: () => Promise.resolve(session),
      refresh,
      onError: vi.fn<() => void>(),
    });
    await sync.check();
    sync.receive("SIGNED_IN", session);
    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenCalledTimes(1);
    sync.receive("SIGNED_OUT", null);
    await vi.runAllTimersAsync();
    expect(refresh).toHaveBeenLastCalledWith(null);
    expect(refresh).toHaveBeenCalledTimes(2);
    sync.stop();
  });

  it("does not redirect password recovery or act after unmount", async () => {
    vi.useFakeTimers();
    const refresh = vi.fn<(_: Session | null) => Promise<void>>().mockResolvedValue();
    const sync = createAuthSync({
      readSession: () => Promise.resolve(null),
      refresh,
      onError: vi.fn<() => void>(),
    });
    sync.receive("PASSWORD_RECOVERY", session);
    await vi.runAllTimersAsync();
    expect(refresh).not.toHaveBeenCalled();
    sync.receive("SIGNED_IN", session);
    sync.stop();
    await vi.runAllTimersAsync();
    await sync.check();
    expect(refresh).not.toHaveBeenCalled();
  });
});
