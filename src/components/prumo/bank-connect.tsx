// Abre o widget da Pluggy (ambiente de teste por enquanto) e registra o banco conectado.
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { PluggyConnectProps } from "pluggy-connect-sdk";
import { z } from "zod";

import { createConnectToken, registerItem } from "@/lib/data/banks.functions";

const successSchema = z.object({ item: z.object({ id: z.string() }) });

// O que o widget entrega em onError.
export interface ConnectError {
  readonly message: string;
  readonly code?: string;
}

// Traduz o erro do widget. Os códigos da Pluggy vêm em inglês dentro de message.
export function connectProblem(error: ConnectError): string {
  const message = error.message;
  if (message.includes("ITEM_USER_ALREADY_EXISTS") || message.includes("same credentials")) {
    return "Esse banco já tem uma conexão na Pluggy. Apague a conexão antiga no painel da Pluggy (Demo > Connected Items) e tente de novo.";
  }
  if (message === "") {
    return "A conexão não terminou. Tente de novo.";
  }
  return `A conexão não terminou: ${message}`;
}

export interface BankConnect {
  readonly open: (itemId: string | null) => void;
  readonly pending: boolean;
  // Banco conectado no widget e o app registrando: a tela mostra o carregamento até ir para
  // "Sincronizando".
  readonly finishing: boolean;
  readonly problem: string;
}

// Sandbox ligado até o go-live; VITE_PLUGGY_SANDBOX=false desliga.
const SANDBOX = import.meta.env["VITE_PLUGGY_SANDBOX"] !== "false";

export function useBankConnect(): BankConnect {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState("");
  const [finishing, setFinishing] = useState(false);

  async function finishConnect(id: string): Promise<void> {
    setFinishing(true);
    try {
      const result = await registerItem({ data: { itemId: id } });
      await queryClient.invalidateQueries();
      if (result.status === "refused") {
        setProblem("Esse banco não pôde ser ligado à sua conta.");
        return;
      }
      await navigate({ to: "/sincronizando/$itemId", params: { itemId: id } });
    } catch {
      setProblem(
        "O banco foi conectado, mas não deu para abrir a sincronização. Atualize a página.",
      );
    } finally {
      setFinishing(false);
    }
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
      onError: (error) => {
        setProblem(connectProblem(error));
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
      // Carrega o widget junto com o pedido do token: no iPhone a espera longa depois do toque
      // às vezes faz o Safari ignorar a abertura.
      void import("pluggy-connect-sdk");
      void start(itemId).catch(() => {
        setProblem("Não deu para abrir a conexão. Tente de novo.");
        setPending(false);
      });
    },
    pending,
    finishing,
    problem,
  };
}
