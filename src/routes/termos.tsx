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
    "Não recomenda investimentos, não promete rendimento, não movimenta dinheiro e não decide por você. O que a Julia e o Nick dizem é informação para a sua decisão.",
  ],
  [
    "De onde vêm os números",
    "Saldos, cartões, faturas, gastos e investimentos vêm dos bancos que você conecta pelo Open Finance, com o seu consentimento. Você revoga o consentimento quando quiser, em Contas.",
  ],
  [
    "Sua conta",
    "Você é responsável pelo acesso à sua conta. Se você compartilhar seus dados com outra pessoa pelo ID Prumo, ela vê só o que você aprovou, até você encerrar. Você pode excluir a conta quando quiser, no Perfil.",
  ],
  ["Mudanças", "Se estes termos mudarem, a nova versão aparece nesta página, com a data."],
];

function Page() {
  return (
    <PhoneFrame>
      <header className="flex h-14 items-center px-6">
        <Link to="/" aria-label="Prumo, página inicial">
          <LogoHorizontal negative className="h-8" />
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
