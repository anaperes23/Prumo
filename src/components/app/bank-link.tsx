import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createPortal } from "react-dom";
import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { useAccount } from "@/hooks/use-finance";
import { finishBankLink, startBankLink } from "@/lib/bank-link.functions";
import { statementEntriesOptions, statementUploadsOptions } from "@/lib/features";

const connectedSchema = z.object({ item: z.object({ id: z.uuid() }) });

interface ConnectionWindowProps {
  readonly token: string;
  readonly onConnected: (itemId: string) => void;
  readonly onFailed: () => void;
  readonly onClosed: () => void;
}

// The connection window of the bank service. It only exists in the browser, so it is loaded when
// the person asks for it, and it is taken down when this piece leaves the screen.
function ConnectionWindow(props: ConnectionWindowProps): ReactElement {
  const container = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const { token } = props;

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const element = container.current;
    let closing = false;
    let takeDown = (): void => {
      closing = true;
    };
    const show = async (): Promise<void> => {
      const { PluggyConnect } = await import("pluggy-connect-sdk");
      if (closing || element === null) {
        return;
      }
      const widget = new PluggyConnect({
        connectToken: token,
        language: "pt",
        includeSandbox: import.meta.env.DEV === true,
        onSuccess: (data) => {
          const connected = connectedSchema.safeParse(data);
          if (connected.success) {
            latest.current.onConnected(connected.data.item.id);
          } else {
            latest.current.onFailed();
          }
        },
        onError: () => {
          latest.current.onFailed();
        },
        onClose: () => {
          latest.current.onClosed();
        },
      });
      takeDown = (): void => {
        closing = true;
        widget.destroy().catch(() => null);
      };
      await widget.init(element);
    };
    show().catch(() => {
      latest.current.onFailed();
      latest.current.onClosed();
    });
    return () => {
      takeDown();
    };
  }, [token]);

  return createPortal(
    <div
      ref={container}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2147483647,
        width: "100vw",
        height: "100vh",
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    />,
    document.body,
  );
}

interface BankLinkProps {
  readonly className: string;
  readonly label?: string;
  // Called once the bank is connected and its accounts are in the app.
  readonly onDone: () => void;
}

// Connects a bank without a file: the person authorises it at the bank, in a window of the
// connection service, and the accounts, cards and movements come to their account.
export function BankLink({
  className,
  label = "Conectar meu banco",
  onDone,
}: BankLinkProps): ReactElement {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const start = useServerFn(startBankLink);
  const finish = useServerFn(finishBankLink);
  const [token, setToken] = useState<string | null>(null);

  const open = useMutation({
    mutationFn: () => start(),
    onSuccess: (result) => {
      if (result.token === null) {
        toast.error("A conexão com o banco não está disponível agora. Tente de novo mais tarde.");
        return;
      }
      setToken(result.token);
    },
    onError: () => {
      toast.error("Não foi possível abrir a conexão. Tente de novo.");
    },
  });

  const bring = useMutation({
    mutationFn: (itemId: string) => finish({ data: { itemId } }),
    onSuccess: async (result) => {
      if (!result.connected || result.accounts === 0) {
        toast.error("O banco não trouxe nenhuma conta ou cartão. Tente conectar de novo.");
        return;
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: statementEntriesOptions(userId).queryKey }),
        queryClient.invalidateQueries({ queryKey: statementUploadsOptions(userId).queryKey }),
        queryClient.invalidateQueries({ queryKey: ["accounts", userId] }),
        queryClient.invalidateQueries({ queryKey: ["transactions", userId] }),
        queryClient.invalidateQueries({ queryKey: ["investments", userId] }),
      ]);
      toast.success(
        result.entries === 1
          ? "Banco conectado: 1 lançamento"
          : `Banco conectado: ${String(result.entries)} lançamentos`,
      );
      onDone();
    },
    onError: () => {
      toast.error("O banco foi autorizado, mas não foi possível trazer os dados. Tente de novo.");
    },
  });

  const busy = open.isPending || bring.isPending || token !== null;
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={busy}
        onClick={() => {
          open.mutate();
        }}
      >
        {bring.isPending ? "Trazendo seus dados…" : label}
      </button>
      {token === null ? null : (
        <ConnectionWindow
          token={token}
          onConnected={(itemId) => {
            setToken(null);
            bring.mutate(itemId);
          }}
          onFailed={() => {
            toast.error("A conexão com o banco não foi concluída.");
          }}
          onClosed={() => {
            setToken(null);
          }}
        />
      )}
    </>
  );
}
