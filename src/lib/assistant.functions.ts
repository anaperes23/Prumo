import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { StatementReading } from "@/lib/assistant.server";
import { interpretRequest, orNull, readStatement } from "@/lib/assistant.server";
import type { ParsedRequest } from "@/lib/finance/requests";
import type { StatementFacts, StatementKind, StatementLine } from "@/lib/finance/statements";
import {
  cleanFacts,
  cleanLines,
  detectedKind,
  matchBank,
  MAXIMUM_LINES,
  NO_FACTS,
  STATEMENT_CATEGORIES,
} from "@/lib/finance/statements";
import { toIsoDate } from "@/lib/format";

const MAXIMUM_FILE = 8_000_000;
const MAXIMUM_REQUEST = 300;
const MAXIMUM_MERCHANTS = 80;
const MERCHANT_LENGTH = 60;

const requestSchema = z.object({
  text: z.string().min(1).max(MAXIMUM_REQUEST),
  merchants: z.array(z.string().max(MERCHANT_LENGTH)).max(MAXIMUM_MERCHANTS),
});

export interface RequestResult {
  readonly parsed: ParsedRequest | null;
}

// Understands a request made to the assistant. The answer itself is calculated in the app.
export const readRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => requestSchema.parse(data))
  .handler(async ({ data }): Promise<RequestResult> => {
    const parsed = await orNull(() =>
      interpretRequest({
        text: data.text.trim(),
        today: toIsoDate(new Date()),
        categories: STATEMENT_CATEGORIES,
        merchants: data.merchants,
      }),
    );
    return { parsed };
  });

const MAXIMUM_STATEMENT_TEXT = 60_000;
const MAXIMUM_NAME = 200;
const STATEMENT_FILE = /^data:(?:application\/pdf|image\/[\w.+-]+);base64,[\w+/=]+$/u;

const statementSchema = z.object({
  kind: z.enum(["conta", "fatura"]),
  fileName: z.string().max(MAXIMUM_NAME),
  text: z.string().max(MAXIMUM_STATEMENT_TEXT),
  file: z.string().max(MAXIMUM_FILE),
});

export interface StatementResult {
  // One of the app's bank codes when the file names its bank.
  readonly bankCode: string | null;
  // What the file really is: the kind the person picked, or the other one when the file shows it.
  readonly kind: StatementKind;
  readonly lines: Array<StatementLine>;
  // The balance left in the account, or the invoice's total, due date and card.
  readonly facts: StatementFacts;
  readonly problem: boolean;
}

const UNREAD_STATEMENT: StatementResult = {
  bankCode: null,
  kind: "conta",
  lines: [],
  facts: NO_FACTS,
  problem: true,
};

// Reads an uploaded statement or invoice; nothing is saved until the person confirms.
export const readStatementFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data) => statementSchema.parse(data))
  .handler(async ({ data }): Promise<StatementResult> => {
    const text = data.text.trim();
    if (data.file !== "" && !STATEMENT_FILE.test(data.file)) {
      return UNREAD_STATEMENT;
    }
    if (text === "" && data.file === "") {
      return UNREAD_STATEMENT;
    }
    const today = toIsoDate(new Date());
    const readAs = (kind: StatementKind): Promise<StatementReading | null> =>
      orNull(() =>
        readStatement({
          invoice: kind === "fatura",
          today,
          text,
          fileData: data.file === "" ? null : data.file,
          fileName: data.fileName,
          categories: STATEMENT_CATEGORIES,
          maximumLines: MAXIMUM_LINES,
        }),
      );
    const first = await readAs(data.kind);
    if (first === null) {
      return UNREAD_STATEMENT;
    }
    // An invoice sent as an account statement (or the reverse) is read again by the right reader.
    const kind = detectedKind(data.kind, first.document);
    const reading = kind === data.kind ? first : await readAs(kind);
    if (reading === null) {
      return UNREAD_STATEMENT;
    }
    return {
      bankCode: matchBank(reading.bank) ?? matchBank(data.fileName),
      kind,
      lines: cleanLines(reading.lines, kind, today),
      facts: cleanFacts(reading.facts, kind, today),
      problem: false,
    };
  });
