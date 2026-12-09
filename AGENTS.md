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

- Every screen renders inside `PhoneFrame`; signed-in screens live under `src/routes/_authenticated/`, whose `route.tsx` shows the tab bar only on the tab paths (Início, Poupar, Raio-X, Futuro, Perfil), and other screens carry a `BackBar`. Shared screen pieces live in `src/components/app/chrome.tsx`. Why: the product is a phone app following the owner's prototype.
- Money logic is pure functions in `src/lib/finance/` (no React, no Supabase), tested in `src/test/`; screens read it through `useFinance`, `useLimit`, `usePlan` and `useSwap`. Why: every number on screen must be reproducible and testable without a browser.
- No example data: banks, balances, cards and entries come only from `statement_uploads`/`statement_entries` (`connectedBanks` in `src/lib/finance/banks.ts`); what a file lacks stays null and hidden. Investments and the loan swap have no source yet. Why: each account shows only its own files.
- Shared reads use the `{ queryKey, queryFn }` helpers in `src/lib/account.ts` and `src/lib/features.ts`; route search params are validated with a zod schema through `safeParse` in `validateSearch`, every field optional. Why: `@tanstack/zod-adapter` does not type-check against zod 4, and lint reads zod's `.catch()` as a promise chain.
- Comments are `//` lines, not `/** */` blocks. Why: lint requires full tags on any JSDoc block.
- Colours, shadows and bank tones are tokens in `src/styles.css` (six brand colours in oklch, the rest `color-mix`; text on lima or coral is tinta); components never hard-code colours except the Google button, the logo components and `public/favicon.svg`. Corners: `rounded-card`, `rounded-field`, `rounded-full`. Why: the brand guide fixes palette, pairings and radii.
- AI calls live in `src/lib/assistant.server.ts` and reach the app only through signed-in server functions in `src/lib/assistant.functions.ts`; the model only reads files and labels requests, and every amount, answer and action comes from `src/lib/finance/` (`requests.ts` builds assistant replies). Why: fixed, auditable calculations with AI only interpreting.
- Assistant rules (Nick/Júlia by identity, wording) are pure functions in `src/lib/secretary.ts`.
- The `_authenticated` loader sends anyone without `onboarding_done_at` to `/boas-vindas`. Why: setup comes right after the first login.
- Root auth sync uses the auth client's same-origin broadcast plus focus/pageshow/visibility checks; defer callback work and clear account caches before refreshing. Why: avoids auth-lock deadlocks and stale account data.
- Sign-in in `src/routes/auth.tsx` is phone + password, no verification (`toAccountEmail` in `src/lib/phone.ts` builds the account address, auto-confirm on), or Google. Why: plain signup until an SMS provider exists; `/confirmar-email` and `/reset-password` stay for links already sent.
- `/confirmar-email` is an empty callback that verifies the user and tries to close; root never redirects it. Why: confirmation must not show app screens in the email browser.
- Pluggy (`src/lib/pluggy.server.ts`) saves a connected account as `statement_uploads` rows; owner is Pluggy's `clientUserId`, webhook re-reads from Pluggy. Why: no caller assigns a bank.
- The management panel is a separate project reaching this app only through `src/routes/api/public/admin/*` (bearer `PRUMO_PANEL_TOKEN`; work in `src/lib/admin-panel.server.ts`, pure rules in `src/lib/panel-rules.ts`). Why: two projects cannot share a database; no admin screen ships in the phone app.
- Panel notices go through `sendPanelEvent` (`src/lib/panel-events.server.ts`): HMAC-signed with `PRUMO_PANEL_TOKEN`, logged in `panel_events`, no balances, never throwing. Why: the app must work when the panel is away.
- Screen openings are recorded by `recordVisit` (`src/lib/visits.ts`) into `app_visits`, insert-only for visitors.
- Feature switches: codes and defaults in `src/lib/shortcuts.ts`, panel overrides in `feature_settings`; entry points check `isFeatureVisible(useFeatures(), code)`, routes stay; every new feature gets a code. Why: Prumo Gestão decides what shows.
- Uploaded statements: one AI reader per file kind (account: movements, balance; invoice: purchases, total, due date, card); `detectedKind` overrides a wrong kind, `statements.ts` decides what enters; saved after the person confirms the bank. Why: every number traces to a sent file.
- Tables of removed features (`purchase_decisions`, `exchange_*`, `saving_*`) are DEPRECATED; drop them only after the new version is published.
- Chunk large uploads and PDF reads. Why: bound phone memory.
