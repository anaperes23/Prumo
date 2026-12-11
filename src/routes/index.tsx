import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { LogoMark } from "@/components/app/logo";
import { Screen } from "@/components/prumo/ui";

const DESCRIPTION =
  "Saldos, cartões, gastos e investimentos de todos os seus bancos em um só lugar, com a Julia ou o Nick no seu WhatsApp.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Prumo — seu dinheiro no prumo" },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: "Prumo — seu dinheiro no prumo" },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Welcome,
});

function Welcome(): ReactElement {
  return (
    <Screen nav={false} className="flex flex-col px-6">
      <div className="flex items-center gap-2 pt-8">
        <LogoMark className="size-9" />
        <span className="font-display text-xl font-semibold">prumo</span>
      </div>
      <div className="mt-auto flex flex-col gap-4 pb-6">
        <h1 className="font-display text-[clamp(2rem,10vw,2.5rem)] leading-[1.05] font-semibold">
          Seu dinheiro no prumo.
        </h1>
        <p className="text-base text-claro">{DESCRIPTION}</p>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            to="/cadastro"
            className="flex min-h-12 items-center justify-center rounded-full bg-lima font-semibold text-tinta"
          >
            Criar conta
          </Link>
          <Link
            to="/auth"
            className="glass flex min-h-12 items-center justify-center rounded-full font-semibold"
          >
            Já tenho conta
          </Link>
        </div>
        <p className="text-center text-xs text-suave">
          Conexão via Open Finance, regulado pelo Banco Central.
        </p>
      </div>
    </Screen>
  );
}
