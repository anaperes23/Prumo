<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), the AI Gateway declaration files
(`src/generated/ai-gateway/models.d.ts`, `models.d.cts`), companion apps
(`expo/`, `mobile/`, `desktop/`), `.lovable/` and agent tooling folders.
The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.

## App structure

- The app follows the "Compilado de construção" doc and the Prumo design canvas: dark `tinta` background, soft violet glass cards (`glass`, `app-fundo`, `topo-violeta` utilities in `src/styles.css`), `lima` for actions, `coral` for alerts. Colours are tokens in `src/styles.css`; components never hard-code colours except bank colours that come from Pluggy, the Google button and the logo. Corners: `rounded-card`, `rounded-field`, `rounded-full`.
- Database: `supabase/migrations/20261210000000_prumo_v2.sql` (owner-approved rebuild on 2026-12-10, applied by hand in the Supabase SQL editor). Values are integer cents; each fact's day is the São Paulo day (`local_date`). Hand-written types in `src/integrations/supabase/types.ts` follow that file.
- Pure rules live in `src/lib/core/` (no React, no Supabase) and are tested in `src/test/`. Screens get their numbers through `src/lib/data/views.ts`, which only joins rows and calls `src/lib/core/`.
- Reads go straight to Supabase with RLS (`src/lib/data/queries.ts`, `{ queryKey, queryFn }` lookups). Writes that need the service role (CPF, phone, consents, finishing onboarding, sharing decisions, recategorizing, banks) are `createServerFn` + `requireSupabaseAuth` in `src/lib/data/*.functions.ts`.
- Pluggy lives in `src/lib/server/pluggy.server.ts` (sandbox until go-live) and `sync.server.ts`. The owner of an item is always Pluggy's `clientUserId`; the webhook (`/api/public/pluggy/webhook`) trusts nothing in the notice and re-reads from Pluggy; each `eventId` is processed once (`webhook_events`).
- A bank whose holder CPF differs from the profile CPF (`identity_match = 'mismatch'`) stays out of totals and out of sharing. CPF is stored encrypted plus an HMAC hash (`src/lib/server/secrets.server.ts`, key `PRUMO_CPF_KEY`).
- Shared account: one-way grants by ID Prumo (`share_requests` → `share_grants` with permissions saldos/cartoes/gastos/investimentos). The scope switcher (Eu / name / Nós) appears only when someone shares with the user; `useOwners(permission)` picks whose rows a screen reads, and `can_read` in RLS checks again.
- Signed-in screens live under `src/routes/_authenticated/`; the loader sends anyone without `onboarding_completed_at` to `/cadastro`, which resumes at the missing step (8 steps; no SMS/e-mail codes for now, only format checks). Bottom nav: Início, Saídas (`/gastos`), Contas, Perfil, with the agent bar ("Converse com a Julia/o Nick" → `/conversa`) above it. The common header (`AppHeader`: avatar, scope switcher, bell → `/atividades`, top tabs Visão geral, Cartões, Investimentos) shows on every screen except Perfil, Conta compartilhada and Atividades.
- Money in and out of a month comes from `src/lib/core/flows.ts` (entradas by group; saídas as Gastos do mês, Compras passadas, Empréstimos, Encargos, Aportes, Pix e transferências). Investments are grouped by market category in `investmentCategory` (`src/lib/core/investments.ts`).
- The in-app agent (`src/lib/core/agent.ts` reads the request, `src/lib/data/agent.functions.ts` answers) stores the chat in `agent_messages`; notes become manual `transactions`, reminders live in `reminders` (`supabase/migrations/20261210130000_lembretes.sql`). Anything that changes data is a proposal the person confirms. With `ANTHROPIC_API_KEY` set, `src/lib/server/agent-ai.server.ts` answers with Claude (Messages API, tool use: faturas, resumo do mês, busca de lançamentos, investimentos, saldos, and `propor_*` tools that only create proposals); without it, or if the call fails, the rule-based reader answers.
- Investments refresh up to 3 times a day (`/api/public/jobs/sync?tarefa=investimentos` every 8 hours) and get a daily snapshot plus CDI (`tarefa=diario`).
- Route search params are validated with a zod schema through `safeParse` in `validateSearch`, every field optional.
- Comments are `//` lines, not `/** */` blocks.
- Sign-in is e-mail (or the phone of accounts created before the rebuild, via `toAccountEmail` in `src/lib/phone.ts`) + password, or Google.
