import { describe, expect, it } from "vitest";

import {
  accountContact,
  formatPhone,
  isPasswordValid,
  toAccountEmail,
  toSmsNumber,
} from "@/lib/phone";

describe("phone sign-in number", () => {
  it("turns a number with DDD into the format the SMS service expects", () => {
    expect(toSmsNumber("(11) 98765-4321")).toBe("+5511987654321");
    expect(toSmsNumber("+55 11 98765 4321")).toBe("+5511987654321");
  });

  it("refuses numbers that are not a mobile with DDD", () => {
    expect(toSmsNumber("98765-4321")).toBeNull();
    expect(toSmsNumber("(11) 3876-4321")).toBeNull();
    expect(toSmsNumber("(11) 38765-4321")).toBeNull();
    expect(toSmsNumber("")).toBeNull();
  });

  it("shows the account phone when there is no e-mail", () => {
    expect(formatPhone("5511987654321")).toBe("(11) 98765-4321");
    expect(accountContact("", "5511987654321")).toBe("(11) 98765-4321");
    expect(accountContact("ana@email.com", "5511987654321")).toBe("ana@email.com");
  });

  it("builds one account address per phone, however the number is typed", () => {
    const typed = toSmsNumber("(11) 98765-4321") ?? "";
    const pasted = toSmsNumber("+55 11 98765 4321") ?? "";
    expect(toAccountEmail(typed)).toBe("5511987654321@celular.prumo.local");
    expect(toAccountEmail(pasted)).toBe(toAccountEmail(typed));
  });

  it("shows the phone, not the account address, in Perfil", () => {
    expect(accountContact("5511987654321@celular.prumo.local", "")).toBe("(11) 98765-4321");
  });

  it("asks for a password of at least 6 characters", () => {
    expect(isPasswordValid("12345")).toBe(false);
    expect(isPasswordValid("123456")).toBe(true);
  });
});
