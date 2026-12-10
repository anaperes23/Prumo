// Abre o widget da Pluggy (ambiente de teste por enquanto) e registra o banco conectado.
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { PluggyConnectProps } from "pluggy-connect-sdk";
import { z } from "zod";

import { createConnectToken, registerItem } from "@/lib/data/banks.functions";

const successSchema = z.object({ item: z.object({ id: z.string() }) });

export interface BankConnect {
  readonly open: (itemId: string | null) => void;
  readonly pending: boolean;
  readonly problem: string;
}

// Sandbox ligado até o go-live; VITE_PLUGGY_SANDBOX=false desliga.
const SANDBOX = import.meta.env["VITE_PLUGGY_SANDBOX"] !== "false";

export function useBankConnect(): BankConnect {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");

  async function finishConnect(id: string): Promise<void> {
    const result = await registerItem({ data: { itemId: id } });
    await queryClient.invalidateQueries();
    if (result.status === "refused") {
      setProblem("Esse banco não pôde ser ligado à sua conta.");
      return;
    }
    await navigate({ to: "/sincronizando/$itemId", params: { itemId: id } });
  }

  async function start(itemId: string | null): Promise<void> {
    setPending(true);
    setProblem("");
    const answer = await createConnectToken({ data: itemId === null ? {} : { itemId } });
    if (answer.token === null) {
      setProblem(answer.problem ?? "Não deu para abrir a conexão.");
      setPending(false);
      return;
    }
    const { PluggyConnect } = await import("pluggy-connect-sdk");
    const props: PluggyConnectProps = {
      connectToken: answer.token,
      language: "pt",
      includeSandbox: SANDBOX,
      onSuccess: (data) => {
        const parsed = successSchema.safeParse(data);
        if (!parsed.success) {
          setProblem("O banco não respondeu como esperado.");
          return;
        }
        const id = parsed.data.item.id;
        void finishConnect(id);
      },
      onError: () => {
        setProblem("A conexão não terminou. Tente de novo.");
      },
      onClose: () => {
        setPending(false);
      },
    };
    if (itemId !== null) {
      props.updateItem = itemId;
    }
    await new PluggyConnect(props).init();
  }

  return {
    open: (itemId) => {
      void start(itemId).catch(() => {
        setProblem("Não deu para abrir a conexão.");
        setPending(false);
      });
    },
    pending,
    problem,
  };
}
