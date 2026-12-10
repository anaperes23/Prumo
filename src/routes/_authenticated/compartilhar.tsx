import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { BackBar, Button, Glass, Initial, Label, Problem } from "@/components/prumo/ui";
import type { ShareGrantRow, ShareRequestRow } from "@/integrations/supabase/types";
import type { Permission } from "@/lib/core/scope";
import { PERMISSIONS } from "@/lib/core/scope";
import { personName, useApp } from "@/lib/data/app-context";
import { setScope } from "@/lib/data/scope-store";
import { decideShare, requestShare, revokeGrant, updateGrant } from "@/lib/data/sharing.functions";

export const Route = createFileRoute("/_authenticated/compartilhar")({
  head: () => ({ meta: [{ title: "Conta compartilhada — Prumo" }] }),
  component: Sharing,
});

const ALL: ReadonlyArray<Permission> = PERMISSIONS.map((permission) => permission.id);

function PermissionPicker({
  value,
  onChange,
}: Readonly<{
  value: ReadonlyArray<Permission>;
  onChange: (next: Array<Permission>) => void;
}>): ReactElement {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-xs text-suave">O que a pessoa pode ver</legend>
      {PERMISSIONS.map((permission) => (
        <label key={permission.id} className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-lima"
            checked={value.includes(permission.id)}
            onChange={(event) => {
              onChange(
                event.target.checked
                  ? [...value, permission.id]
                  : value.filter((item) => item !== permission.id),
              );
            }}
          />
          {permission.name}
        </label>
      ))}
    </fieldset>
  );
}

function Sharing(): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const [prumoId, setPrumoId] = useState("");
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState(false);
  const [copied, setCopied] = useState(false);

  async function invite(): Promise<void> {
    setProblem("");
    const answer = await requestShare({ data: { prumoId, offerReciprocal: false } });
    if (answer.ok) {
      setSent(true);
      setPrumoId("");
      await queryClient.invalidateQueries();
    } else {
      setProblem(answer.problem ?? "");
    }
  }

  return (
    <div className="flex flex-col">
      <BackBar title="Conta compartilhada" to="/perfil" />
      <div className="flex flex-col gap-4 px-4">
        <p className="px-1 text-sm text-claro">
          Quem aprova passa a mostrar saldos, cartões, gastos ou investimentos para a outra pessoa.
          É de mão única: para os dois se verem, cada um aprova o pedido do outro. Ninguém movimenta
          dinheiro de ninguém.
        </p>

        {app.sharing.requestsToMe.map((request) => (
          <RequestCard key={request.id} request={request} />
        ))}

        {app.sharing.outgoing.map((grant) => (
          <OutgoingCard key={grant.id} grant={grant} />
        ))}

        {app.sharing.incoming.map((grant) => (
          <IncomingCard key={grant.id} grant={grant} />
        ))}

        <Glass className="flex flex-col gap-3">
          <Label>Seu ID Prumo</Label>
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xl font-semibold tracking-wide">
              {app.me.profile.prumo_id}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard.writeText(app.me.profile.prumo_id).finally(() => {
                  setCopied(true);
                });
              }}
              className="cursor-pointer rounded-full bg-lima px-3 py-1.5 text-xs font-semibold text-tinta"
            >
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
          <p className="text-xs text-suave">
            Passe este ID para quem vai pedir para ver seus dados. Seu CPF, e-mail e celular nunca
            aparecem.
          </p>
        </Glass>

        <Glass className="flex flex-col gap-3">
          <label htmlFor="prumo-id" className="text-sm font-semibold">
            Pedir para ver os dados de alguém
          </label>
          <input
            id="prumo-id"
            placeholder="PRM-XXXX-XXXX"
            autoCapitalize="characters"
            value={prumoId}
            onChange={(event) => {
              setPrumoId(event.target.value.toUpperCase());
              setSent(false);
            }}
            className="h-12 rounded-field border border-input bg-black/20 px-4 font-display tracking-wide outline-hidden focus-visible:border-lima"
          />
          <Problem text={problem} />
          {sent ? (
            <p className="text-sm text-lima">Pedido enviado. A pessoa precisa aprovar.</p>
          ) : null}
          <Button
            disabled={prumoId.trim() === ""}
            onClick={() => {
              void invite();
            }}
          >
            Enviar pedido
          </Button>
          {app.sharing.myRequests.length > 0 ? (
            <Label>
              {app.sharing.myRequests.length}{" "}
              {app.sharing.myRequests.length === 1
                ? "pedido esperando resposta"
                : "pedidos esperando resposta"}
            </Label>
          ) : null}
          <p className="text-xs text-suave">
            A pessoa recebe o pedido e escolhe o que mostrar. Qualquer um dos dois pode encerrar
            quando quiser.
          </p>
        </Glass>
      </div>
    </div>
  );
}

function RequestCard({ request }: Readonly<{ request: ShareRequestRow }>): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const [permissions, setPermissions] = useState<Array<Permission>>([...ALL]);
  const [busy, setBusy] = useState(false);
  const name = personName(app.sharing.people, request.requester_id);
  const prumoId =
    app.sharing.people.find((person) => person.userId === request.requester_id)?.prumoId ?? "";

  async function decide(approve: boolean, block: boolean): Promise<void> {
    setBusy(true);
    await decideShare({
      data: { requestId: request.id, approve, permissions, excludedItemIds: [], block },
    });
    await queryClient.invalidateQueries();
    setBusy(false);
  }

  return (
    <Glass className="flex flex-col gap-3 border-lima/60">
      <Label>Pedido recebido</Label>
      <div className="flex items-center gap-3">
        <Initial name={name} color="bg-coral" />
        <div>
          <div className="text-sm font-semibold">{name} quer ver seus dados</div>
          <Label>{prumoId}</Label>
        </div>
      </div>
      <PermissionPicker value={permissions} onChange={setPermissions} />
      <p className="text-xs text-suave">
        Ao aprovar, só {name} passa a ver o que você marcou. Você não passa a ver os dados dessa
        pessoa.
      </p>
      <div className="flex gap-2">
        <Button
          tone="vidro"
          className="flex-1"
          disabled={busy}
          onClick={() => {
            void decide(false, false);
          }}
        >
          Recusar
        </Button>
        <Button
          className="flex-1"
          disabled={busy || permissions.length === 0}
          onClick={() => {
            void decide(true, false);
          }}
        >
          Aprovar
        </Button>
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          void decide(false, true);
        }}
        className="w-fit cursor-pointer text-xs text-coral"
      >
        Recusar e bloquear
      </button>
    </Glass>
  );
}

function OutgoingCard({ grant }: Readonly<{ grant: ShareGrantRow }>): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const [permissions, setPermissions] = useState<Array<Permission>>(
    grant.permissions.filter((item): item is Permission => ALL.some((id) => id === item)),
  );
  const name = personName(app.sharing.people, grant.reader_id);

  async function save(): Promise<void> {
    await updateGrant({
      data: { grantId: grant.id, permissions, excludedItemIds: grant.excluded_item_ids },
    });
    await queryClient.invalidateQueries();
  }

  async function end(): Promise<void> {
    await revokeGrant({ data: { grantId: grant.id } });
    await queryClient.invalidateQueries();
  }

  return (
    <Glass className="flex flex-col gap-3">
      <div className="text-sm font-semibold">{name} vê seus dados</div>
      <PermissionPicker value={permissions} onChange={setPermissions} />
      <div className="flex gap-2">
        <Button
          tone="vidro"
          className="flex-1"
          onClick={() => {
            void end();
          }}
        >
          Encerrar
        </Button>
        <Button
          className="flex-1"
          onClick={() => {
            void save();
          }}
        >
          Salvar
        </Button>
      </div>
    </Glass>
  );
}

function IncomingCard({ grant }: Readonly<{ grant: ShareGrantRow }>): ReactElement {
  const app = useApp();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const name = personName(app.sharing.people, grant.owner_id);
  const names = PERMISSIONS.filter((permission) => grant.permissions.includes(permission.id)).map(
    (permission) => permission.name,
  );

  return (
    <Glass className="flex flex-col gap-3">
      <div className="text-sm font-semibold">Você vê os dados de {name}</div>
      <Label>{names.join(" · ")}</Label>
      <div className="flex gap-2">
        <Button
          tone="vidro"
          className="flex-1"
          onClick={() => {
            void revokeGrant({ data: { grantId: grant.id } }).then(() =>
              queryClient.invalidateQueries(),
            );
          }}
        >
          Encerrar
        </Button>
        <Button
          className="flex-1"
          onClick={() => {
            setScope({ kind: "together" });
            void navigate({ to: "/inicio" });
          }}
        >
          Ver visão Nós
        </Button>
      </div>
      <Link to="/inicio" className="sr-only">
        Início
      </Link>
    </Glass>
  );
}
