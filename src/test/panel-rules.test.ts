import { describe, expect, it } from "vitest";

import { isPanelAuthorized, rankScreens, trackedPath } from "@/lib/panel-rules";

const KEY = "k".repeat(40);

describe("ligação do painel de gestão", () => {
  it("só abre com a chave exata", () => {
    expect(isPanelAuthorized(`Bearer ${KEY}`, KEY)).toBe(true);
    expect(isPanelAuthorized(`Bearer ${KEY}x`, KEY)).toBe(false);
    expect(isPanelAuthorized(`Bearer ${KEY.slice(1)}`, KEY)).toBe(false);
    expect(isPanelAuthorized(`Bearer ${"j".repeat(40)}`, KEY)).toBe(false);
    expect(isPanelAuthorized(KEY, KEY)).toBe(false);
    expect(isPanelAuthorized("Bearer ", KEY)).toBe(false);
    expect(isPanelAuthorized(null, KEY)).toBe(false);
  });

  it("fica fechada quando a chave não foi configurada ou é curta", () => {
    expect(isPanelAuthorized("Bearer ", "")).toBe(false);
    expect(isPanelAuthorized("Bearer abc", "abc")).toBe(false);
  });
});

describe("registro de acessos", () => {
  it("conta as telas do app e ignora a confirmação de e-mail", () => {
    expect(trackedPath("/inicio")).toBe("/inicio");
    expect(trackedPath("/gastos/")).toBe("/gastos");
    expect(trackedPath("/")).toBe("/");
    expect(trackedPath("/confirmar-email")).toBeNull();
    expect(trackedPath("/api/public/admin/users")).toBeNull();
  });

  it("ordena as telas da mais usada para a menos usada, com nome", () => {
    const ranked = rankScreens([
      { path: "/gastos", visits: 3, people: 2, anonymousVisits: 0 },
      { path: "/poupar", visits: 9, people: 4, anonymousVisits: 0 },
      { path: "/", visits: 3, people: 0, anonymousVisits: 3 },
    ]);
    expect(ranked.map((screen) => screen.name)).toEqual([
      "Poupar",
      "Extrato completo",
      "Tela de abertura",
    ]);
  });
});
