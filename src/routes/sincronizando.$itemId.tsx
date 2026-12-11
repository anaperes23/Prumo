import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoadingScreen } from "@/components/app/loading-screen";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";
import type { ReactElement } from "react";

import { useBankConnect } from "@/components/prumo/bank-connect";
import { BankBadge, BankDot, Button, Glass, Problem, Screen } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { bankFromText, isAggregator } from "@/lib/core/banks";
import type { Product, ProductProgress } from "@/lib/core/items";
import { productProgress } from "@/lib/core/items";
import { registerItem } from "@/lib/data/banks.functions";
import { finishOnboarding } from "@/lib/data/profile.functions";

export const Route = createFileRoute("/sincronizando/$itemId")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user === null) {
      throw redirect({ to: "/auth" });
    }
  },
  head: () => ({ meta: [{ title: "Sincronizando — Prumo" }] }),
  component: Syncing,
});

const POLL_MS = 4000;

const PRODUCTS = [
  { key: "accounts", name: "Contas e saldos" },
  { key: "creditCards", name: "Cartões e faturas" },
  { key: "transactions", name: "Transações" },
  { key: "investments", name: "Investimentos" },
] as const;

const PROGRESS_NAME: Readonly<Record<ProductProgress, string>> = {
  fila: "Na fila",
  sincronizando: "Sincronizando",
  pronto: "Pronto",
  erro: "Com aviso",
};

function Syncing(): ReactElement {
  const { itemId } = Route.useParams();
  const navigate = Route.useNavigate();
  const queryClient = useQueryClient();
  const connect = useBankConnect();
  const item = useQuery({
    queryKey: ["sync-item", itemId],
    queryFn: async () => {
      // Sem webhook (ambiente local), a própria tela pede ao servidor para ler a Pluggy de novo.
      const synced = await registerItem({ data: { itemId } });
      if (synced.status === "synced") {
        await queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[0] !== "sync-item",
        });
      }
      const { data } = await supabase
        .from("pluggy_items")
        .select("*")
        .eq("id", itemId)
        .maybeSingle();
      const { data: accounts } = await supabase
        .from("accounts")
        .select("type, name")
        .eq("item_id", itemId);
      return { item: data, accounts: accounts ?? [] };
    },
    refetchInterval: (query) => (query.state.data?.item?.status === "UPDATED" ? false : POLL_MS),
  });
  const row = item.data?.item ?? null;
  // MeuPluggy traz os bancos que a pessoa já tinha lá: mostra o banco, não o conector.
  const bankNames = Array.from(
    new Set(
      (item.data?.accounts ?? [])
        .filter((account) => account.type === "BANK")
        .map((account) => bankFromText(account.name)?.name ?? account.name ?? ""),
    ),
  ).filter((entry) => entry !== "");
  const name =
    bankNames.length > 0
      ? bankNames.join(" e ")
      : isAggregator(row?.connector_name ?? null)
        ? "Seu banco"
        : (row?.connector_name ?? "Banco");
  const banks = item.data?.accounts.filter((account) => account.type === "BANK").length ?? 0;
  const cards = item.data?.accounts.filter((account) => account.type === "CREDIT").length ?? 0;

  // O loading aparece no toque e fica até a tela Início abrir de fato.
  const [leaving, setLeaving] = useState(false);

  async function goHome(): Promise<void> {
    setLeaving(true);
    try {
      await finishOnboarding();
      await queryClient.invalidateQueries();
      await navigate({ to: "/inicio", replace: true });
    } catch {
      setLeaving(false);
    }
  }

  function detail(key: Product): string {
    const progress = productProgress(row?.status_detail ?? null, key, row?.status ?? "UPDATING");
    if (progress === "pronto" && key === "accounts") {
      return `${String(banks)} ${banks === 1 ? "conta" : "contas"}`;
    }
    if (progress === "pronto" && key === "creditCards") {
      return `${String(cards)} ${cards === 1 ? "cartão" : "cartões"}`;
    }
    return PROGRESS_NAME[progress];
  }

  const identity =
    row?.identity_match === "match"
      ? "CPF confere"
      : row?.identity_match === "mismatch"
        ? "CPF diferente do seu"
        : "Conferindo";

  return (
    <Screen nav={false} className="flex flex-col gap-5 px-6 pt-10">
      <div className="flex flex-col items-center gap-3 text-center">
        {isAggregator(row?.connector_name ?? null) || bankFromText(name) !== null ? (
          <BankBadge bank={bankFromText(bankNames[0] ?? name)} name={name} />
        ) : (
          <BankDot
            name={name}
            logo={row?.connector_logo ?? null}
            color={row?.connector_color ?? null}
          />
        )}
        <h1 className="font-display text-[clamp(1.45rem,6.5vw,1.75rem)] font-semibold">
          {name} conectado
        </h1>
        <p className="text-sm text-claro">
          Estamos trazendo seus dados. Pode seguir para o app, a gente avisa quando terminar.
        </p>
      </div>
      <Glass className="flex flex-col gap-3">
        {row === null || row.identity_match === null ? null : (
          <Line
            name="Titularidade conferida"
            value={identity}
            state={
              row?.identity_match === "mismatch"
                ? "erro"
                : row?.identity_match === "match"
                  ? "pronto"
                  : "sincronizando"
            }
          />
        )}
        {PRODUCTS.map((product) => (
          <Line
            key={product.key}
            name={product.name}
            value={detail(product.key)}
            state={productProgress(
              row?.status_detail ?? null,
              product.key,
              row?.status ?? "UPDATING",
            )}
          />
        ))}
      </Glass>
      {row?.identity_match === "mismatch" ? (
        <p className="text-sm text-coral">
          Este banco está em outro CPF. Ele fica fora dos totais e não aparece no compartilhamento.
        </p>
      ) : null}
      <p className="text-xs text-suave">
        Pelo Open Finance, algumas transações podem levar até 24 h para aparecer.
      </p>
      <Problem text={connect.problem} />
      {connect.finishing || leaving ? <LoadingScreen /> : null}
      <div className="mt-auto flex flex-col gap-3">
        <Button
          onClick={() => {
            void goHome();
          }}
        >
          Ir para o início
        </Button>
        <Button
          tone="vidro"
          disabled={connect.pending}
          onClick={() => {
            connect.open(null);
          }}
        >
          Conectar outro banco
        </Button>
      </div>
    </Screen>
  );
}

function Line({
  name,
  value,
  state,
}: Readonly<{ name: string; value: string; state: ProductProgress }>): ReactElement {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span aria-hidden="true" className="grid size-6 place-items-center">
        {state === "pronto" ? <Check className="size-4 text-lima" /> : null}
        {state === "erro" ? <X className="size-4 text-coral" /> : null}
        {state === "sincronizando" ? <Loader2 className="size-4 animate-spin text-claro" /> : null}
        {state === "fila" ? <span className="size-2 rounded-full bg-white/30" /> : null}
      </span>
      <span className="flex-1">{name}</span>
      <span className="text-xs text-suave">{value}</span>
    </div>
  );
}
