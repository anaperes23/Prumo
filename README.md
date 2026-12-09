# Prumo

App de organização financeira pessoal (**Decida com prumo.**)

Este repositório está preparado para rodar **fora do Lovable**: Vite + TanStack Start + Nitro, Supabase, Pluggy (Open Finance) e OpenAI.

## Requisitos

- Node 22+ ou [Bun](https://bun.sh)
- Conta Supabase (pode usar o backend já existente)
- Conta [Pluggy](https://pluggy.ai) para Open Finance
- (Opcional) chave OpenAI para leitura de extratos e assistente

## Configuração

```bash
cp .env.example .env
# Edite .env e preencha:
#   SUPABASE_SERVICE_ROLE_KEY
#   PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET
#   OPENAI_API_KEY (opcional)
```

## Desenvolvimento

```bash
bun install   # ou: npm install
bun run dev   # http://localhost:3000
```

Login inicial: **celular + senha** (não depende do Google).

Em desenvolvimento, o widget Pluggy mostra o **Sandbox (Pluggy Bank)** para testar a conexão sem banco real.

## Scripts

| Comando | Descrição |
|---------|-----------|
| `bun run dev` | Servidor de desenvolvimento |
| `bun run build` | Build de produção |
| `bun run start` | Sobe o build (`node .output/server/index.mjs`) |
| `bun run test` | Testes |

## Open Finance (Pluggy)

1. Preencha `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET` no `.env`
2. `bun run dev` → entre na conta → **Adicionar banco**
3. Escolha o conector Sandbox e use as credenciais de teste da Pluggy
4. Contas e lançamentos entram em `statement_uploads` / `statement_entries`

Webhook (quando houver URL pública HTTPS):

```text
https://SEU-DOMINIO/api/public/pluggy/webhook
```

## Estrutura relevante

- `src/lib/pluggy.server.ts` — API Pluggy (server only)
- `src/components/app/bank-link.tsx` — widget de conexão
- `src/routes/api/public/pluggy/webhook.ts` — avisos da Pluggy
- `src/lib/ai/openai-gateway.ts` — IA (substitui o gateway Lovable)
- `src/lib/assistant.server.ts` — leitura de extrato e interpretação de pedidos

## Deploy

Defina as mesmas variáveis de ambiente no host e publique o build Nitro/Vite (Vercel, Cloudflare, Node, Railway, etc.).
