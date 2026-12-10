import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BankBadge, SecretaryAvatar } from "@/components/app/bits";
import { Caps, LINK, PILL, PILL_OUTLINE, TopBar } from "@/components/app/chrome";
import { ConnectBanks } from "@/components/app/connect-banks";
import { StatementList } from "@/components/app/statement-upload";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccount, useFeatures, useFinance } from "@/hooks/use-finance";
import { useProfileUpdate } from "@/hooks/use-profile";
import { supabase } from "@/integrations/supabase/client";
import { profileOptions } from "@/lib/account";
import { deleteMyAccount } from "@/lib/account.functions";
import { check, statementUploadsOptions } from "@/lib/features";
import { formatMoney } from "@/lib/format";
import { isMobileNumber, otherSecretary, readSecretary, SECRETARIES } from "@/lib/secretary";
import { isFeatureVisible } from "@/lib/shortcuts";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({
    meta: [
      { title: "Perfil e privacidade — Prumo" },
      {
        name: "description",
        content: "Seu assistente, o que o Prumo guarda, as mensagens e os seus direitos.",
      },
      { property: "og:title", content: "Perfil e privacidade — Prumo" },
      {
        property: "og:description",
        content: "Seu assistente, o que o Prumo guarda, as mensagens e os seus direitos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfileScreen,
});

const LAST_DAY = 31;
const LINE = "flex min-h-12 items-center justify-between gap-4 border-t border-border py-2";
const CHECK = "size-6 shrink-0 cursor-pointer accent-primary";
const OWN_TABLES = [
  "bank_connections",
  "statement_uploads",
  "statement_entries",
  "category_overrides",
  "cut_choices",
  "money_goals",
  "assistant_notes",
] as const;
const REVOKE_AFTER = 30_000;

async function collectData(userId: string): Promise<string> {
  const profile = await supabase.from("profiles").select("*").eq("id", userId);
  check(profile.error);
  const tables = await Promise.all(
    OWN_TABLES.map(async (table) => {
      const { data, error } = await supabase.from(table).select("*").eq("user_id", userId);
      check(error);
      return [table, data ?? []] as const;
    }),
  );
  return JSON.stringify({ profiles: profile.data ?? [], ...Object.fromEntries(tables) }, null, 2);
}

function download(text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "prumo-meus-dados.json";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, REVOKE_AFTER);
}

function ProfileScreen() {
  const { userId, email } = useAccount();
  const finance = useFinance();
  const features = useFeatures();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const removeAccount = useServerFn(deleteMyAccount);
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const { data: uploads = [] } = useQuery(statementUploadsOptions(userId));
  const { save, pending } = useProfileUpdate();
  const [name, setName] = useState(profile.display_name);
  const [day, setDay] = useState(profile.income_day === null ? "" : String(profile.income_day));
  const [phone, setPhone] = useState(profile.whatsapp_number ?? "");
  const [connecting, setConnecting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const secretary = readSecretary(profile.secretary);
  const other = SECRETARIES[otherSecretary(secretary.code)];
  const dayValue = Number(day);
  const dayValid = Number.isInteger(dayValue) && dayValue >= 1 && dayValue <= LAST_DAY;
  const changed =
    name.trim() !== profile.display_name || (dayValid && dayValue !== profile.income_day);
  const notified =
    profile.notify_spending_alerts || profile.notify_invoice_due || profile.notify_weekly_summary;
  const whatsapp = profile.whatsapp_consent_at !== null;

  const exportData = useMutation({
    mutationFn: () => collectData(userId),
    onSuccess: download,
    onError: () => {
      toast.error("Não foi possível reunir os seus dados. Tente de novo.");
    },
  });

  async function leave(): Promise<void> {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
  }

  const erase = useMutation({
    mutationFn: async () => {
      await removeAccount();
      await leave();
    },
    onSuccess: async () => {
      toast.success("Conta e dados excluídos");
      await navigate({ to: "/", replace: true });
    },
    onError: () => {
      toast.error("Não foi possível excluir a conta. Tente de novo.");
    },
  });

  return (
    <>
      <TopBar />
      <section className="mx-5 rounded-card bg-primary p-5 text-primary-foreground">
        <h1 className="text-[28px] leading-[34px] font-semibold">Perfil e privacidade</h1>
        <p className="mt-1 text-[15px] break-words">
          {email}
          {profile.income_day === null
            ? ""
            : ` · dinheiro entra no dia ${String(profile.income_day)}`}
        </p>
      </section>

      <main className="grid gap-6 px-6 pt-5">
        <section>
          <Caps className="mb-2">Seus dados</Caps>
          <form
            className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3 border-t border-border pt-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (changed && name.trim() !== "" && dayValid) {
                save({ display_name: name.trim(), income_day: dayValue }, () => {
                  toast.success("Dados atualizados");
                });
              }
            }}
          >
            <div className="grid gap-1.5">
              <Label htmlFor="display-name">Como chamar você</Label>
              <Input
                id="display-name"
                autoComplete="given-name"
                className="h-12 rounded-field bg-card"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="income-day">Dia da renda</Label>
              <Input
                id="income-day"
                inputMode="numeric"
                className="h-12 rounded-field bg-card"
                value={day}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
            </div>
            {changed ? (
              <button
                type="submit"
                className={`${PILL_OUTLINE} col-span-2`}
                disabled={pending || name.trim() === "" || !dayValid}
              >
                Salvar
              </button>
            ) : null}
          </form>
        </section>

        <section>
          <Caps className="mb-2">Seu assistente</Caps>
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-border pt-3">
            <SecretaryAvatar code={secretary.code} />
            <div className="min-w-0">
              <p className="font-semibold">{secretary.name}</p>
              <p className="text-[13px] text-muted-foreground">Assistente virtual do Prumo (IA)</p>
            </div>
            <button
              type="button"
              aria-label={`Trocar para ${other.name}`}
              disabled={pending}
              onClick={() => {
                save({ secretary: other.code }, () => {
                  toast.success(`Agora quem acompanha você é ${other.name}`);
                });
              }}
              className={`${PILL_OUTLINE} border-primary text-primary`}
            >
              Trocar
            </button>
          </div>
        </section>

        <section>
          <Caps className="mb-2">O que o Prumo guarda</Caps>
          <div className={LINE}>
            <span>Arquivos enviados</span>
            <span className="text-muted-foreground">
              {uploads.length === 0 ? "Nenhum" : String(uploads.length)}
            </span>
          </div>
          <StatementList />
          <div className={LINE}>
            <span>Contas conectadas</span>
            <span className="text-muted-foreground">
              {finance.banks.filter((bank) => bank.hasAccount).length === 0
                ? "Nenhuma"
                : String(finance.banks.filter((bank) => bank.hasAccount).length)}
            </span>
          </div>
          <ul>
            {finance.banks
              .filter((bank) => bank.hasAccount)
              .map((bank) => (
              <li
                key={bank.code}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-1.5"
              >
                <BankBadge bank={bank} className="size-9 text-xs" />
                <span className="truncate text-[15px]">{bank.name}</span>
                <span className="money text-sm">{formatMoney(bank.balance)}</span>
              </li>
            ))}
          </ul>
          {finance.cards.length === 0 ? null : (
            <ul>
              {finance.cards.map((card) => (
                <li
                  key={card.card.uploadId}
                  className="flex items-center justify-between gap-3 py-1.5 text-[15px]"
                >
                  <span className="truncate">{card.card.name}</span>
                  <span className="money shrink-0">{formatMoney(card.invoice)}</span>
                </li>
              ))}
            </ul>
          )}
          {isFeatureVisible(features, "conectar") ? (
            <button
              type="button"
              onClick={() => {
                setConnecting(true);
              }}
              className={`${LINK} h-11 cursor-pointer`}
            >
              Enviar outro extrato ou fatura
            </button>
          ) : null}
        </section>

        <section>
          <Caps className="mb-2">Mensagens</Caps>
          <label className={`${LINE} cursor-pointer`}>
            <span>Avisos por notificação e e-mail</span>
            <input
              type="checkbox"
              className={CHECK}
              checked={notified}
              disabled={pending}
              onChange={(event) => {
                const enabled = event.target.checked;
                save({
                  notify_spending_alerts: enabled,
                  notify_invoice_due: enabled,
                  notify_weekly_summary: enabled,
                  notify_investments: enabled,
                  notify_market: enabled,
                });
              }}
            />
          </label>
          <label className={`${LINE} cursor-pointer`}>
            <span>WhatsApp, só se você ativar</span>
            <input
              type="checkbox"
              className={CHECK}
              checked={whatsapp}
              disabled={pending || (!whatsapp && !isMobileNumber(phone))}
              onChange={(event) => {
                save({
                  whatsapp_number: phone.trim(),
                  whatsapp_consent_at: event.target.checked ? new Date().toISOString() : null,
                });
              }}
            />
          </label>
          <div className="grid gap-1.5 pb-2">
            <Label htmlFor="whatsapp-number">Número do WhatsApp, com DDD</Label>
            <Input
              id="whatsapp-number"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="(11) 91234-5678"
              className="h-12 rounded-field bg-card"
              value={phone}
              disabled={whatsapp}
              onChange={(event) => {
                setPhone(event.target.value);
              }}
            />
            <p className="text-[13px] text-muted-foreground">
              {whatsapp
                ? "Para trocar o número, desmarque o WhatsApp primeiro."
                : "Informe o número com DDD (11 dígitos) e marque a caixa para aceitar as mensagens."}{" "}
              O envio pelo WhatsApp ainda não está ativo.
            </p>
          </div>
          {isFeatureVisible(features, "whatsapp") ? (
            <Link to="/whatsapp" className={LINK}>
              Ver o que chega pelo WhatsApp
            </Link>
          ) : null}
        </section>

        <section>
          <Caps className="mb-2">Seus direitos</Caps>
          {profile.loan_swap_hidden ? (
            <div className={LINE}>
              <span>Ofertas de troca de empréstimo escondidas</span>
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  save({ loan_swap_hidden: false });
                }}
                className={`${LINK} cursor-pointer`}
              >
                Mostrar
              </button>
            </div>
          ) : null}
          <div className={LINE}>
            <Link to="/privacidade" className="underline underline-offset-4">
              Política de privacidade
            </Link>
          </div>
          <div className={LINE}>
            <Link to="/termos" className="underline underline-offset-4">
              Termos de uso
            </Link>
          </div>
          <div className={LINE}>
            <button
              type="button"
              disabled={exportData.isPending}
              onClick={() => {
                exportData.mutate();
              }}
              className="cursor-pointer underline underline-offset-4"
            >
              {exportData.isPending ? "Reunindo os seus dados…" : "Baixar meus dados"}
            </button>
          </div>
          <div className={LINE}>
            <button
              type="button"
              onClick={() => {
                setDeleting(true);
              }}
              className="cursor-pointer font-semibold underline underline-offset-4"
            >
              Excluir conta e todos os dados
            </button>
          </div>
        </section>

        <p className="text-[13px] text-muted-foreground">
          Nunca pedimos a senha do seu banco nem repassamos seus dados.
        </p>
        <button
          type="button"
          onClick={() => {
            void leave().then(() => navigate({ to: "/auth", replace: true }));
          }}
          className={`${PILL_OUTLINE} grid-flow-col gap-2`}
        >
          <LogOut className="size-4" />
          Sair da conta
        </button>
      </main>

      <ConnectBanks open={connecting} onOpenChange={setConnecting} />
      <Drawer open={deleting} shouldScaleBackground={false} onOpenChange={setDeleting}>
        <DrawerContent className="mx-auto max-w-[460px] rounded-t-card">
          <div className="grid gap-3 px-5 pb-8">
            <DrawerHeader className="px-0 text-left">
              <DrawerTitle className="text-xl font-bold">Excluir a conta?</DrawerTitle>
              <DrawerDescription>
                Sua conta, os arquivos enviados, as metas e as anotações são apagados agora. Não dá
                para desfazer.
              </DrawerDescription>
            </DrawerHeader>
            <button
              type="button"
              className={PILL}
              disabled={erase.isPending}
              onClick={() => {
                erase.mutate();
              }}
            >
              {erase.isPending ? "Excluindo…" : "Excluir conta e todos os dados"}
            </button>
            <button
              type="button"
              className={PILL_OUTLINE}
              disabled={erase.isPending}
              onClick={() => {
                setDeleting(false);
              }}
            >
              Manter minha conta
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
