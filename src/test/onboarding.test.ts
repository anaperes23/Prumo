import { describe, expect, it } from "vitest";

import { canFinishOnboarding } from "@/lib/onboarding";

describe("primeira entrada", () => {
  it("não conclui sem um extrato ou fatura", () => {
    expect(canFinishOnboarding(0)).toBe(false);
  });

  it("conclui depois de adicionar um extrato ou fatura", () => {
    expect(canFinishOnboarding(1)).toBe(true);
  });
});
