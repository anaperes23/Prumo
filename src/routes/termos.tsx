import { createFileRoute, Link } from "@tanstack/react-router";

import { LogoHorizontal } from "@/components/app/logo";
import { PhoneFrame } from "@/components/app/phone-frame";
import { LEGAL_VERSION, TERMS_SECTIONS } from "@/lib/legal";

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
        <p className="mt-1 text-sm text-muted-foreground">{LEGAL_VERSION}</p>
        {TERMS_SECTIONS.map(([title, text]) => (
          <section key={title} className="mt-6">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed">{text}</p>
          </section>
        ))}
      </main>
    </PhoneFrame>
  );
}
