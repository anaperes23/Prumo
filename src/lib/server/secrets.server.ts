// CPF guardado cifrado (AES-256-GCM) e com um hash (HMAC) para comparar sem abrir.
// A chave fica em PRUMO_CPF_KEY: 32 bytes em base64. Nunca no repositório.
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

import { onlyDigits } from "@/lib/core/cpf";

const KEY_BYTES = 32;
const IV_BYTES = 12;

function key(): Buffer {
  const raw = Buffer.from(process.env["PRUMO_CPF_KEY"] ?? "", "base64");
  if (raw.length !== KEY_BYTES) {
    throw new Error("PRUMO_CPF_KEY precisa ter 32 bytes em base64.");
  }
  return raw;
}

export function hashDocument(document: string): string {
  return createHmac("sha256", key()).update(onlyDigits(document)).digest("hex");
}

export function encryptDocument(document: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(onlyDigits(document), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString("base64")).join(".");
}

export function decryptDocument(sealed: string): string {
  const [iv, tag, data] = sealed.split(".").map((part) => Buffer.from(part, "base64"));
  if (iv === undefined || tag === undefined || data === undefined) {
    throw new Error("CPF cifrado inválido.");
  }
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
