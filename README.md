# Prumo

Seu dinheiro no prumo: saldos, cartões, gastos e investimentos de todos os bancos em um só lugar, pelo Open Finance (Pluggy), com a Julia ou o Nick.

Vite + TanStack Start + Nitro, Supabase e Pluggy.

## Requisitos

- Node 22+ ou [Bun](https://bun.sh)
- Projeto Supabase com o banco `supabase/migrations/20261210000000_prumo_v2.sql` aplicado
- Conta [Pluggy](https://pluggy.ai) (por enquanto só o ambiente de teste)

## Configuração

```bash
cp .env.example .env
# Preencha as chaves do Supabase, da Pluggy e PRUMO_CPF_KEY (veja .env.example)
```

## Desenvolvimento

```bash
bun install   # ou: npm install
bun run dev   # http://localhost:3000
```

| Comando | Descrição |
|---------|-----------|
| `bun run dev` | Servidor de desenvolvimento |
| `bun run build` | Build de produção |
| `bun run lint` | ESLint + Oxlint (regras estritas) |
| `bun run test` | Testes das regras de cálculo |

## Open Finance (Pluggy)

1. Preencha `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`.
2. Cadastre-se no app. No último passo (ou em Contas), toque em **Conectar banco**.
3. Escolha o conector Sandbox (Pluggy Bank) e use as credenciais de teste da Pluggy.
4. A tela Sincronizando acompanha a carga; contas, cartões, faturas, transações e investimentos entram nas tabelas do Prumo.

No computador (sem URL pública) não há webhook: a tela Sincronizando pede ao servidor para ler a Pluggy a cada 4 segundos até o banco ficar pronto, e "Atualizar agora" em Contas leva para essa tela. Deixe `PRUMO_PUBLIC_URL` vazio.

Webhook (só com URL pública HTTPS, definida em `PRUMO_PUBLIC_URL`):

```text
https://SEU-DOMINIO/api/public/pluggy/webhook
```

## Tarefas agendadas

Chamadas com `Authorization: Bearer $LOVABLE_CRON_SECRET` (no computador, rode à mão quando quiser, por exemplo `curl -X POST -H "Authorization: Bearer $LOVABLE_CRON_SECRET" "http://localhost:3000/api/public/jobs/sync?tarefa=diario"`):

| Quando | Chamada |
|--------|---------|
| A cada 8 horas (até 3 vezes por dia) | `POST /api/public/jobs/sync?tarefa=investimentos` |
| Uma vez por dia, 23h | `POST /api/public/jobs/sync?tarefa=diario` (fotografia da carteira e CDI) |

Na Vercel, `vercel.json` agenda as duas tarefas uma vez por dia (investimentos às 17h e a
fotografia às 23h, horário de Brasília). A Vercel chama com `GET` e
`Authorization: Bearer $CRON_SECRET`: crie a variável `CRON_SECRET` no projeto da Vercel.

## Estrutura

- `src/lib/core/` — regras de cálculo puras (datas, dinheiro, gastos, cartões, investimentos, bancos, escopo), testadas em `src/test/`
- `src/lib/server/` — Pluggy, sincronização e CPF cifrado (só servidor)
- `src/lib/data/` — leituras com RLS, server functions e montagem dos números de cada tela
- `src/components/prumo/` — peças do design (vidro, navegação, conexão de banco)
- `src/routes/` — boas-vindas, entrar, cadastro, sincronizando e as telas logadas em `_authenticated/`
