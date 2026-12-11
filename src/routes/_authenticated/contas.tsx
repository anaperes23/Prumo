import { useQueryClient } from "@tanstack/react-query";
import { LoadingScreen } from "@/components/app/loading-screen";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { useBankConnect } from "@/components/prumo/bank-connect";
import { BankBadge, Button, Empty, Glass, Label, Money, Problem } from "@/components/prumo/ui";
import type { AccountRow, ItemRow } from "@/integrations/supabase/types";
import { todayInSaoPaulo } from "@/lib/core/dates";
import { isAggregator } from "@/lib/core/banks";
import { accountKindName, consentWarningDays, itemHealth } from "@/lib/core/items";
import { useApp } from "@/lib/data/app-context";
import { disconnectItem, refreshItem } from "@/lib/data/banks.functions";
import { itemBank, updatedLabel, useBalances } from "@/lib/data/views";

export const Route = createFileRoute("/_authenticated/contas")({
  head: () => ({ meta: [{ title: "Contas — Prumo" }] }),
  component: Accounts,
});

function Accounts(): ReactElement {
  const app = useApp();
  const balances = useBalances();
  const connect = useBankConnect();

  return (
    <div className="flex flex-col gap-4 px-4">
      <h1 className="px-1 font-display text-[1.5rem] font-semibold">Saldo em contas</h1>
      <Glass className="flex flex-col gap-1">
        <Label>Saldo em contas</Label>
        <Money
          cents={balances.totalCents}
          hidden={app.hidden}
          className="text-[28px] font-semibold"
        />
        <Label>
          {balances.counted} {balances.counted === 1 ? "conta" : "contas"} em {balances.banks}{" "}
          {balances.banks === 1 ? "banco" : "bancos"} ·{" "}
          {updatedLabel(balances.lastUpdate).toLowerCase()}
        </Label>
      </Glass>

      {balances.items.length === 0 ? (
        <Empty
          title="Nenhum banco conectado"
          text="Conecte pelo Open Finance. O Prumo só lê seus dados e nunca movimenta dinheiro."
        />
      ) : (
        balances.items.map((item) => (
          <ItemCard
            key={item.id}
            item={item}
            accounts={balances.accounts.filter((account) => account.item_id === item.id)}
            mine={item.user_id === app.userId}
            hidden={app.hidden}
            onRenew={() => {
              connect.open(item.id);
            }}
          />
        ))
      )}

      <Problem text={connect.problem} />
      {connect.finishing ? <LoadingScreen /> : null}
      <Button
        tone="vidro"
        disabled={connect.pending}
        onClick={() => {
          connect.open(null);
        }}
      >
        + Conectar banco
      </Button>
    </div>
  );
}

interface ItemCardProps {
  readonly item: ItemRow;
  readonly accounts: ReadonlyArray<AccountRow>;
  readonly mine: boolean;
  readonly hidden: boolean;
  readonly onRenew: () => void;
}

function ItemCard({ item, accounts, mine, hidden, onRenew }: ItemCardProps): ReactElement {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const health = itemHealth({
    status: item.status,
    identityMatch: item.identity_match,
    consentExpiresAt: item.consent_expires_at,
  });
  const consentDays = consentWarningDays(item.consent_expires_at, todayInSaoPaulo());
  const brand = itemBank(item, accounts);
  const firstName = accounts.find((account) => account.type === "BANK")?.name ?? null;
  const name =
    brand?.name ??
    (isAggregator(item.connector_name)
      ? (firstName ?? "Banco conectado")
      : (item.connector_name ?? "Banco"));

  async function refresh(): Promise<void> {
    setBusy(true);
    await refreshItem({ data: { itemId: item.id } });
    await queryClient.invalidateQueries();
    setBusy(false);
    await navigate({ to: "/sincronizando/$itemId", params: { itemId: item.id } });
  }

  async function disconnect(): Promise<void> {
    setBusy(true);
    await disconnectItem({ data: { itemId: item.id } });
    await queryClient.invalidateQueries();
    setBusy(false);
  }

  if (health === "blocked") {
    return (
      <Glass className="flex flex-col gap-3 border-coral/60">
        <div className="flex items-center gap-3">
          <BankBadge bank={brand} name={name} />
          <div>
            <div className="text-sm font-semibold">{name}</div>
            <div className="text-xs text-coral">Bloqueado · fora dos totais</div>
          </div>
        </div>
        <p className="text-xs text-claro">
          O CPF desta conta é diferente do seu. Para ver contas de outra pessoa, use a conta
          compartilhada.
        </p>
        {mine ? (
          <div className="flex gap-2">
            <Button
              tone="vidro"
              className="flex-1"
              disabled={busy}
              onClick={() => {
                void disconnect();
              }}
            >
              Desconectar
            </Button>
            <Link
              to="/compartilhar"
              className="flex min-h-12 flex-1 items-center justify-center rounded-full bg-lima text-sm font-semibold text-tinta"
            >
              Compartilhar
            </Link>
          </div>
        ) : null}
      </Glass>
    );
  }

  const bank = accounts.filter((account) => account.type === "BANK");
  const status =
    health === "syncing"
      ? "Atualizando agora…"
      : health === "reconnect" || health === "waiting"
        ? "Precisa reconectar"
        : health === "outdated"
          ? "Desatualizado"
          : updatedLabel(item.last_updated_at);

  return (
    <Glass className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <BankBadge bank={brand} name={name} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{name}</div>
          <div
            className={
              health === "ok" || health === "syncing" ? "text-xs text-suave" : "text-xs text-coral"
            }
          >
            {status}
          </div>
        </div>
      </div>
      {bank.map((account) => (
        <div key={account.id} className="flex items-center justify-between gap-2 text-sm">
          <span className="text-claro">
            {accountKindName(account.subtype)}
            {account.number_last4 === null ? "" : ` ●●●● ${account.number_last4}`}
          </span>
          <Money cents={account.balance_cents ?? 0} hidden={hidden} />
        </div>
      ))}
      {accounts.some((account) => account.type === "CREDIT") ? (
        <Link to="/cartoes" className="text-xs text-lima">
          {accounts.filter((account) => account.type === "CREDIT").length} cartão(ões) · ver faturas
        </Link>
      ) : null}
      {consentDays === null ? null : (
        <div className="flex items-center justify-between gap-2 rounded-field bg-coral/15 px-3 py-2 text-xs">
          <span>
            {consentDays < 0
              ? "Consentimento vencido"
              : `Consentimento expira em ${String(consentDays)} dias`}
          </span>
          {mine ? (
            <button
              type="button"
              onClick={onRenew}
              className="cursor-pointer font-semibold text-lima"
            >
              Renovar
            </button>
          ) : null}
        </div>
      )}
      {mine ? (
        confirming ? (
          <div className="flex flex-col gap-2">
            <p className="text-xs text-claro">
              Desconectar apaga deste app as contas, transações e investimentos deste banco.
            </p>
            <div className="flex gap-2">
              <Button
                tone="vidro"
                className="flex-1"
                onClick={() => {
                  setConfirming(false);
                }}
              >
                Cancelar
              </Button>
              <Button
                tone="coral"
                className="flex-1"
                disabled={busy}
                onClick={() => {
                  void disconnect();
                }}
              >
                Desconectar
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-4 text-xs">
            {health === "reconnect" || health === "waiting" ? (
              <button
                type="button"
                onClick={onRenew}
                className="cursor-pointer font-semibold text-lima"
              >
                Reconectar
              </button>
            ) : (
              <button
                type="button"
                disabled={busy || health === "syncing"}
                onClick={() => {
                  void refresh();
                }}
                className="cursor-pointer text-lima disabled:opacity-40"
              >
                Atualizar agora
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirming(true);
              }}
              className="cursor-pointer text-suave"
            >
              Desconectar
            </button>
          </div>
        )
      ) : null}
    </Glass>
  );
}
