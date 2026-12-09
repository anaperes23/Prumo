import { Blob, Buffer, File } from "node:buffer";
import { describe, expect, it } from "vitest";

import { canUploadStatement } from "@/lib/statement-file-policy";
import { readStatementTextPrefix, statementDataUrl } from "@/lib/statement-file-reading";

describe("arquivos de extrato e fatura", () => {
  it("aceita arquivos maiores que 1 GB", () => {
    expect(canUploadStatement(1024 * 1024 * 1024 + 1)).toBe(true);
    expect(canUploadStatement(1_500_000_000)).toBe(true);
  });

  it("limita o envio a 2 GB", () => {
    expect(canUploadStatement(2 * 1024 * 1024 * 1024)).toBe(true);
    expect(canUploadStatement(2 * 1024 * 1024 * 1024 + 1)).toBe(false);
  });

  it("recusa arquivos vazios", () => {
    expect(canUploadStatement(0)).toBe(false);
  });

  it("lê texto em partes e identifica uma leitura parcial", async () => {
    const file = new Blob(["a".repeat(300_000)]);
    const reading = await readStatementTextPrefix(file);
    expect(reading.text).toHaveLength(60_000);
    expect(reading.partial).toBe(true);
  });

  it("remove bytes vazios antes do cabeçalho sem alterar o conteúdo do PDF", async () => {
    const content = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const bytes = new Uint8Array(content.length + 493_403);
    bytes.set(content, 493_403);
    const file = new File([bytes], "Fatura_2.pdf", { type: "application/pdf" });
    const dataUrl = await statementDataUrl(file);
    const encoded = dataUrl.split(",")[1] ?? "";
    expect(Array.from(Buffer.from(encoded, "base64"))).toEqual(Array.from(content));
  });
});
