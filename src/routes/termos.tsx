import { createFileRoute, Link } from "@tanstack/react-router";

import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";

export const Route = createFileRoute("/termos")({
  head: () => ({
    meta: [
      { title: "Termos de uso — Prumo" },
      { name: "description", content: "As regras de uso do Prumo, em linguagem direta." },
      { property: "og:title", content: "Termos de uso — Prumo" },
      { property: "og:description", content: "As regras de uso do Prumo, em linguagem direta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

const SECTIONS: ReadonlyArray<readonly [string, string]> = [
  [
    "O que o Prumo é",
    "Um aplicativo que organiza as informações do seu dinheiro e mostra contas simples sobre elas. O Prumo não é banco, não guarda nem movimenta dinheiro.",
  ],
  [
    "O que o Prumo não faz",
    "Não recomenda investimentos, não promete rendimento e não decide por você. As sugestões de corte e as ofertas mostradas são informações para a sua decisão.",
  ],
  [
    "De onde vêm os números",
    "Os saldos, gastos e faturas das telas vêm só dos extratos e faturas que você envia e do que você pede para anotar. Sem um arquivo enviado, as telas ficam vazias.",
  ],
  [
    "Sua conta",
    "Você é responsável pelo acesso à sua conta e pelas informações que envia. Você pode excluir a conta quando quiser, no Perfil.",
  ],
  ["Mudanças", "Se estes termos mudarem, a nova versão aparece nesta página, com a data."],
];

function Page() {
  return (
    <PhoneFrame>
      <header className="flex h-14 items-center px-6">
        <Link to="/" aria-label="Prumo, página inicial">
          <LogoHorizontal negative={false} className="h-8" />
        </Link>
      </header>
      <main className="px-6 pb-10">
        <h1 className="text-[28px] leading-[34px] font-semibold">Termos de uso</h1>
        <p className="mt-1 text-sm text-muted-foreground">Versão de dezembro de 2026.</p>
        {SECTIONS.map(([title, text]) => (
          <section key={title} className="mt-6">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed">{text}</p>
          </section>
        ))}
      </main>
    </PhoneFrame>
  );
}
