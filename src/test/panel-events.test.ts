import { describe, expect, it } from "vitest";

import { isDelivered, signPanelEvent } from "@/lib/panel-events";

const KEY = "k".repeat(40);

describe("avisos ao painel de gestão", () => {
  it("assina o aviso com a chave compartilhada, a hora e o conteúdo", () => {
    // Reference value from `printf '1.x' | openssl dgst -sha256 -hmac <KEY>`.
    expect(signPanelEvent("x", "1", KEY)).toBe(
      "d0fdcb1b357dc589940a79bc15ab3dc82589e105d621d5203f7acb1f3fd2a4fc",
    );
    expect(signPanelEvent("y", "1", KEY)).not.toBe(signPanelEvent("x", "1", KEY));
    expect(signPanelEvent("x", "2", KEY)).not.toBe(signPanelEvent("x", "1", KEY));
    expect(signPanelEvent("x", "1", `${KEY}z`)).not.toBe(signPanelEvent("x", "1", KEY));
  });

  it("só considera entregue o aviso que o painel aceitou", () => {
    expect(isDelivered(200)).toBe(true);
    expect(isDelivered(204)).toBe(true);
    expect(isDelivered(404)).toBe(false);
    expect(isDelivered(500)).toBe(false);
    expect(isDelivered(null)).toBe(false);
  });
});
