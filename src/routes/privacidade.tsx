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
    "Nome, e-mail, celular, CPF (criptografado), foto se você enviar, o agente escolhido e os dados dos bancos que você conecta pelo Open Finance: contas, saldos, cartões, faturas, transações e investimentos.",
  ],
  [
    "Para que usamos",
    "Para mostrar seus números e conferir se cada banco conectado está no seu CPF. Só quem você aprova pela conta compartilhada vê seus dados. Não vendemos nem repassamos seus dados.",
  ],
  ["Senha do banco", "O Prumo nunca pede a senha do seu banco e não movimenta o seu dinheiro."],
  [
    "Inteligência artificial",
    "Nick e Julia são assistentes virtuais. Os valores mostrados são calculados pelo Prumo com regras fixas a partir dos dados dos seus bancos.",
  ],
  [
    "Seus direitos",
    "Em Contas você desconecta um banco e apaga os dados dele. No Perfil você exclui a conta com tudo o que está guardado, a qualquer momento.",
  ],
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
