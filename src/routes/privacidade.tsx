import { createFileRoute, Link } from "@tanstack/react-router";

import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";

export const Route = createFileRoute("/privacidade")({
  head: () => ({
    meta: [
      { title: "Política de privacidade — Prumo" },
      { name: "description", content: "O que o Prumo guarda, para que usa e como você apaga." },
      { property: "og:title", content: "Política de privacidade — Prumo" },
      {
        property: "og:description",
        content: "O que o Prumo guarda, para que usa e como você apaga.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

const SECTIONS: ReadonlyArray<readonly [string, string]> = [
  [
    "O que guardamos",
    "Seu celular (ou o e-mail da conta Google), o nome pelo qual você quer ser chamado, o dia em que o dinheiro entra, o assistente escolhido, o número de WhatsApp se você informar, os lançamentos dos extratos e faturas que você enviar, suas metas, seus cortes e o que você pedir para anotar.",
  ],
  [
    "Para que usamos",
    "Só para calcular os seus números: quanto cabe por dia, onde dá para poupar e como andam os seus gastos e metas. Não vendemos nem repassamos seus dados.",
  ],
  ["Senha do banco", "O Prumo nunca pede a senha do seu banco e não movimenta o seu dinheiro."],
  [
    "Inteligência artificial",
    "Nick e Júlia são assistentes virtuais. A inteligência artificial lê os arquivos que você envia e entende os pedidos que você escreve; os valores são calculados pelo Prumo com regras fixas.",
  ],
  [
    "Seus direitos",
    "No Perfil você pode baixar os seus dados, apagar os arquivos enviados e excluir a conta com tudo o que está guardado, a qualquer momento.",
  ],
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
        <h1 className="text-[28px] leading-[34px] font-semibold">Política de privacidade</h1>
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
