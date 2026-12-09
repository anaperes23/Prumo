import { createFileRoute, Link } from "@tanstack/react-router";

import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";

const DESCRIPTION =
  "Envie o extrato do mês. O Prumo diz quanto cabe por dia até o salário e onde dá para cortar.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Prumo — quanto você pode gastar hoje?" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Prumo — quanto você pode gastar hoje?" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const PROMISES: ReadonlyArray<string> = [
  "Nunca pedimos a senha do seu banco.",
  "Seus dados servem só para os seus números.",
  "Você apaga tudo quando quiser.",
];

function Landing() {
  return (
    <PhoneFrame className="flex flex-col">
      <header className="flex h-14 items-center justify-between px-6">
        <LogoHorizontal negative={false} className="h-8" />
        <Link
          to="/auth"
          search={{ modo: "entrar" }}
          className="flex h-11 items-center font-semibold underline underline-offset-4"
        >
          Entrar
        </Link>
      </header>

      <main className="flex flex-1 flex-col px-6 pt-8 pb-6">
        <p className="text-[15px] font-semibold text-primary">Decida com prumo.</p>
        <h1 className="mt-2 text-[44px] leading-[1.02] font-semibold">
          Quanto você pode gastar hoje?
        </h1>
        <p className="mt-4 text-lg leading-snug">
          Envie o extrato do mês. Em 2 minutos o Prumo diz quanto cabe por dia até o salário e onde
          dá para cortar.
        </p>

        <div className="mt-6 rounded-card bg-primary p-5 text-primary-foreground">
          <p className="text-xs font-semibold tracking-[0.8px] uppercase">Exemplo de resposta</p>
          <p className="mt-1 font-display text-[26px] leading-tight font-semibold">
            R$ 90 por dia até 5 de janeiro.
          </p>
          <p className="mt-2 text-[15px]">E R$ 525 por mês que dá para cortar.</p>
        </div>

        <Link
          to="/auth"
          search={{ modo: "criar" }}
          className="mt-5 grid h-14 place-items-center rounded-full bg-primary text-base font-semibold text-primary-foreground transition-transform active:scale-[0.98]"
        >
          Descobrir com meu extrato
        </Link>
        <Link
          to="/auth"
          search={{ modo: "entrar" }}
          className="mx-auto mt-2 flex h-11 items-center font-semibold text-primary underline underline-offset-4"
        >
          Já tenho conta
        </Link>

        <ul className="mt-6">
          {PROMISES.map((promise) => (
            <li key={promise} className="border-t border-border py-3 text-[15px]">
              {promise}
            </li>
          ))}
        </ul>

        <nav className="mt-auto flex gap-6 pt-6 text-sm text-muted-foreground">
          <Link to="/privacidade" className="underline underline-offset-4">
            Privacidade
          </Link>
          <Link to="/termos" className="underline underline-offset-4">
            Termos
          </Link>
        </nav>
      </main>
    </PhoneFrame>
  );
}
