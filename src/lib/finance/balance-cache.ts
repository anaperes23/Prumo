// Local cache of the last known balances so the UI can show them instantly
// while the fresh data is loaded from Supabase.
const KEY = "prumo.balance.cache.v1";

export interface CachedBalance {
  readonly bankCode: string;
  readonly kind: "conta" | "fatura";
  readonly amount: number;
  readonly date: string | null;
  readonly label: string;
}

interface CacheShape {
  readonly userId: string;
  readonly updatedAt: string;
  readonly balances: ReadonlyArray<CachedBalance>;
}

function readAll(): CacheShape | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === null) {
      return null;
    }
    const parsed = JSON.parse(raw) as CacheShape;
    return parsed.userId !== undefined && Array.isArray(parsed.balances) ? parsed : null;
  } catch {
    return null;
  }
}

export function readBalanceCache(userId: string): ReadonlyArray<CachedBalance> {
  const cache = readAll();
  return cache !== null && cache.userId === userId ? cache.balances : [];
}

export function writeBalanceCache(userId: string, balances: ReadonlyArray<CachedBalance>): void {
  try {
    const payload: CacheShape = {
      userId,
      updatedAt: new Date().toISOString(),
      balances,
    };
    localStorage.setItem(KEY, JSON.stringify(payload));
  } catch {
    // Storage full or blocked — ignore.
  }
}

export function clearBalanceCache(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Ignore.
  }
}
