import { describe, expect, it } from "vitest";

import { dailyResults } from "@/lib/core/investments";

describe("dailyResults", () => {
  it("acumula o rendimento de cada dia contra o dia anterior", () => {
    const points = [
      { date: "2026-12-15", grossCents: 100_000, flowsCents: 0 },
      { date: "2026-12-16", grossCents: 130_000, flowsCents: 0 },
    ];
    const result = dailyResults(points, 120_000, "2026-12-17", "2026-12-16");
    expect(result).toEqual([
      { date: "2026-12-17", previousDate: "2026-12-16", deltaCents: -10_000, accumulatedCents: 20_000 },
      { date: "2026-12-16", previousDate: "2026-12-15", deltaCents: 30_000, accumulatedCents: 30_000 },
    ]);
  });

  it("não conta aporte como rendimento", () => {
    const points = [
      { date: "2026-12-15", grossCents: 100_000, flowsCents: 0 },
      { date: "2026-12-16", grossCents: 150_500, flowsCents: 50_000 },
    ];
    expect(dailyResults(points, 150_500, "2026-12-16", "2026-12-01")[0]?.deltaCents).toBe(500);
  });
});
