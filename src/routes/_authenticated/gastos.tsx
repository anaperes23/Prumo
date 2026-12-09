import { createFileRoute } from "@tanstack/react-router";

import { BackBar } from "@/components/app/chrome";
import { SpendingPanel } from "@/components/app/spending-panel";
import { useFinance } from "@/hooks/use-finance";
import type { SpendingSearch } from "@/lib/spending-search";
import { spendingSearchSchema } from "@/lib/spending-search";

export const Route = createFileRoute("/_authenticated/gastos")({
  validateSearch: (raw): SpendingSearch => {
    const parsed = spendingSearchSchema.safeParse(raw);
    return parsed.success ? parsed.data : {};
  },
  head: () => ({
    meta: [
      { title: "Extrato completo — Prumo" },
      { name: "description", content: "Tudo o que entrou e saiu, com busca e filtros." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Statement,
});

function Statement() {
  const finance = useFinance();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <BackBar to="/raio-x" label="Raio-X" />
      <SpendingPanel
        finance={finance}
        search={search}
        onChange={(changes) => {
          void navigate({
            to: ".",
            search: (previous) => ({ ...previous, ...changes }),
            replace: true,
            resetScroll: false,
          });
        }}
      />
    </>
  );
}
