// Adapter de IA independente do @lovable.dev/ai-gateway.
// Requer OPENAI_API_KEY no ambiente do server.

import { z } from "zod";

const OPENAI_URL = "https://api.openai.com/v1/responses";

export class GatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GatewayError";
  }
}

type ContentPart =
  | { type: "input_text"; text: string }
  | { type: "input_image"; image_url: string }
  | { type: "input_file"; filename: string; file_data: string };

type UserMessage = {
  role: "user";
  content: string | ContentPart[];
};

type StreamInput = {
  model?: string;
  instructions?: string;
  input: string | UserMessage[];
  text?: {
    format?: {
      type: "json_schema";
      name: string;
      strict?: boolean;
      schema: Record<string, unknown>;
    };
  };
};

type DeltaEvent = { type: "response.output_text.delta"; delta: string };

function modelName(): string {
  return process.env["OPENAI_MODEL"] ?? "gpt-4.1-mini";
}

function apiKey(): string {
  const key = process.env["OPENAI_API_KEY"] ?? "";
  if (key === "") {
    throw new GatewayError("OPENAI_API_KEY não configurada.");
  }
  return key;
}

// Chama a Responses API e devolve um async iterable de deltas de texto
// (mesmo formato que o código antigo lia do gateway Lovable).
export async function streamResponse(
  input: StreamInput,
): Promise<AsyncIterable<DeltaEvent>> {
  const body: Record<string, unknown> = {
    model: input.model?.replace(/^openai\//u, "") ?? modelName(),
    instructions: input.instructions,
    input: input.input,
    stream: true,
  };
  if (input.text?.format !== undefined) {
    body["text"] = { format: input.text.format };
  }

  const response = await fetch(OPENAI_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120_000),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new GatewayError(
      `OpenAI respondeu ${String(response.status)}: ${detail.slice(0, 200)}`,
    );
  }
  if (response.body === null) {
    throw new GatewayError("OpenAI não devolveu corpo na resposta.");
  }

  return iterateSse(response.body);
}

async function* iterateSse(body: ReadableStream<Uint8Array>): AsyncIterable<DeltaEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const chunks = buffer.split("\n");
    buffer = chunks.pop() ?? "";
    for (const line of chunks) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("data:")) {
        continue;
      }
      const data = trimmed.slice(5).trim();
      if (data === "" || data === "[DONE]") {
        continue;
      }
      try {
        const event = JSON.parse(data) as { type?: string; delta?: string };
        if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
          yield { type: "response.output_text.delta", delta: event.delta };
        }
      } catch {
        // ignora linhas SSE malformadas
      }
    }
  }
}

export async function readText(stream: AsyncIterable<DeltaEvent>): Promise<string> {
  let text = "";
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") {
      text += event.delta;
    }
  }
  return text;
}

export function parseJson<T>(text: string, schema: z.ZodType<T>): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
