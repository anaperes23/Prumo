import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight, Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { Button, Glass, Initial, Label, Problem } from "@/components/prumo/ui";
import { supabase } from "@/integrations/supabase/client";
import { hideEmail, hidePhone } from "@/lib/core/phone-mask";
import { useApp } from "@/lib/data/app-context";
import { deleteAccount } from "@/lib/data/profile.functions";
import { avatarUrl } from "@/lib/data/queries";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({ meta: [{ title: "Perfil — Prumo" }] }),
  component: Profile,
});

const MAX_AVATAR = 5 * 1024 * 1024;

function Row({ children, to }: Readonly<{ children: ReactNode; to: string }>): ReactElement {
  return (
    <Link to={to} className="flex min-h-12 items-center justify-between gap-2 text-sm">
      {children}
      <ChevronRight className="size-4 text-suave" />
    </Link>
  );
}

function Profile(): ReactElement {
  const app = useApp();
  const profile = app.me.profile;
  const queryClient = useQueryClient();
  const navigate = Route.useNavigate();
  const file = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState("");
  const [deleting, setDeleting] = useState(false);
  const photo = useQuery({
    queryKey: ["avatar", profile.avatar_path],
    queryFn: () => avatarUrl(profile.avatar_path),
  });
  const pending = app.sharing.requestsToMe.length;
  const agentName = profile.agent === "nick" ? "Nick" : "Julia";

  async function update(values: {
    agent?: string;
    hide_values?: boolean;
    avatar_path?: string;
  }): Promise<void> {
    await supabase.from("profiles").update(values).eq("user_id", app.userId);
    await queryClient.invalidateQueries();
  }

  async function upload(picked: File): Promise<void> {
    if (picked.size > MAX_AVATAR || !picked.type.startsWith("image/")) {
      setProblem("Escolha uma imagem de até 5 MB.");
      return;
    }
    const path = `${app.userId}/foto-${String(Date.now())}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, picked, { contentType: picked.type, upsert: true });
    if (error !== null) {
      setProblem("Não deu para enviar a foto.");
      return;
    }
    if (profile.avatar_path !== null) {
      await supabase.storage.from("avatars").remove([profile.avatar_path]);
    }
    await update({ avatar_path: path });
  }

  async function signOut(): Promise<void> {
    await supabase.auth.signOut();
    queryClient.clear();
    await navigate({ to: "/", replace: true });
  }

  async function remove(): Promise<void> {
    const result = await deleteAccount();
    if (result.ok) {
      await signOut();
    } else {
      setProblem(result.problem ?? "Não deu para excluir agora.");
    }
  }

  return (
    <div className="flex flex-col gap-4 px-4 pt-6">
      <div className="flex flex-col items-center gap-3">
        <button
          type="button"
          aria-label="Trocar foto"
          onClick={() => file.current?.click()}
          className="cursor-pointer"
        >
          {photo.data === null || photo.data === undefined ? (
            <Initial name={profile.display_name ?? "P"} color="bg-lima" size="lg" />
          ) : (
            <img src={photo.data} alt="" className="size-16 rounded-full object-cover" />
          )}
        </button>
        <input
          ref={file}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const picked = event.target.files?.[0];
            if (picked !== undefined) {
              void upload(picked);
            }
          }}
        />
        <h1 className="font-display text-2xl font-semibold">{profile.display_name ?? "Você"}</h1>
        <div className="glass flex items-center gap-3 rounded-full py-1.5 pr-1.5 pl-4">
          <span className="text-xs text-suave">ID Prumo</span>
          <span className="font-display text-sm font-semibold tracking-wide">
            {profile.prumo_id}
          </span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(profile.prumo_id).finally(() => {
                setCopied(true);
              });
            }}
            className="cursor-pointer rounded-full bg-lima px-3 py-1.5 text-xs font-semibold text-tinta"
          >
            {copied ? "Copiado" : "Copiar"}
          </button>
        </div>
      </div>

      <Problem text={problem} />

      <Glass className="flex flex-col gap-3">
        <Label>Agente e contato</Label>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Initial
              name={agentName}
              color={agentName === "Nick" ? "bg-coral" : "bg-lilas"}
              size="sm"
            />
            <span className="text-sm">Agente: {agentName}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void update({ agent: agentName === "Nick" ? "julia" : "nick" });
            }}
            className="cursor-pointer text-sm text-lima"
          >
            Trocar para {agentName === "Nick" ? "Julia" : "Nick"}
          </button>
        </div>
        <div className="text-sm">
          <div>WhatsApp</div>
          <Label>
            {profile.phone_e164 === null ? "Sem celular" : hidePhone(profile.phone_e164)}
          </Label>
        </div>
        <div className="text-sm">
          <div>E-mail</div>
          <Label>{profile.email === null ? "Sem e-mail" : hideEmail(profile.email)}</Label>
        </div>
      </Glass>

      <Glass className="flex flex-col">
        <Label>Dados</Label>
        <button
          type="button"
          onClick={() => {
            void update({ hide_values: !profile.hide_values });
          }}
          className="flex min-h-12 cursor-pointer items-center justify-between text-sm"
        >
          <span>{profile.hide_values ? "Mostrar valores" : "Esconder valores"}</span>
          {profile.hide_values ? (
            <Eye className="size-4 text-suave" />
          ) : (
            <EyeOff className="size-4 text-suave" />
          )}
        </button>
        <Row to="/contas">
          <span>Bancos conectados</span>
        </Row>
        <Row to="/compartilhar">
          <span>
            Conta compartilhada
            {pending > 0 ? (
              <span className="ml-2 rounded-full bg-coral px-2 py-0.5 text-xs text-tinta">
                {pending} convite
              </span>
            ) : null}
          </span>
        </Row>
        <Row to="/privacidade">
          <span>Privacidade</span>
        </Row>
      </Glass>

      {deleting ? (
        <Glass className="flex flex-col gap-3">
          <p className="text-sm text-claro">
            Excluir a conta desconecta seus bancos e apaga seus dados do Prumo. Isso não pode ser
            desfeito.
          </p>
          <div className="flex gap-2">
            <Button
              tone="vidro"
              className="flex-1"
              onClick={() => {
                setDeleting(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              tone="coral"
              className="flex-1"
              onClick={() => {
                void remove();
              }}
            >
              Excluir
            </Button>
          </div>
        </Glass>
      ) : null}

      <Button
        tone="vidro"
        onClick={() => {
          void signOut();
        }}
      >
        Sair
      </Button>
      {deleting ? null : (
        <button
          type="button"
          onClick={() => {
            setDeleting(true);
          }}
          className="cursor-pointer pb-4 text-center text-xs text-suave"
        >
          Excluir minha conta
        </button>
      )}
    </div>
  );
}
