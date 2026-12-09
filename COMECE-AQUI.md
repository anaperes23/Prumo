# Prumo — comece aqui (sem Lovable)

O código neste pasta **já está desacoplado do editor Lovable**.  
Vite, auth Google, IA e Pluggy sandbox foram preparados.

## O que eu já fiz no código

- [x] `vite.config.ts` independente (TanStack Start + Nitro + Tailwind)
- [x] Pacotes `@lovable.dev/*` removidos do `package.json`
- [x] Auth Google via `supabase.auth.signInWithOAuth` (sem cloud-auth-js)
- [x] Storage de sessão padrão do browser (sem preview Lovable)
- [x] IA via `src/lib/ai/openai-gateway.ts` (OpenAI Responses API)
- [x] Pluggy com `includeSandbox: true` em desenvolvimento
- [x] `.env.example`, README e scripts `dev` / `build` / `start`
- [x] Supabase URL + publishable key copiados do export (backend atual)

## O que só você pode preencher (obrigatório)

No arquivo **`.env`** (já existe; não commitar):

1. **`SUPABASE_SERVICE_ROLE_KEY`**  
   - Painel Lovable Cloud ou Supabase do projeto → Settings → API → `service_role`  
   - Sem isso o server não grava sync da Pluggy

2. **`PLUGGY_CLIENT_ID`** e **`PLUGGY_CLIENT_SECRET`**  
   - Dashboard Pluggy → sua aplicação → credenciais  
   - **Gere um secret novo** (o anterior foi exposto no chat)  
   - Não cole o secret em chat de novo

3. **`OPENAI_API_KEY`** (opcional no início)  
   - Só para leitura de PDF/extrato e Nick/Júlia

## Rodar na sua máquina

```bash
cd prumo          # esta pasta
cp .env.example .env   # se ainda não tiver .env
# edite .env e preencha SERVICE_ROLE + Pluggy

npm install       # ou: bun install
npm run dev       # http://localhost:3000
```

1. Abra `http://localhost:3000`
2. Crie conta com **celular + senha**
3. **Adicionar banco** → no widget escolha **Sandbox / Pluggy Bank**
4. Use o usuário de teste da Pluggy (ex.: `user-ok` — veja o guia Sandbox da Pluggy)
5. Confira saldo e lançamentos no Início

## Webhook (depois de publicar)

Com URL pública HTTPS:

```text
https://SEU-DOMINIO/api/public/pluggy/webhook
```

Configure no dashboard Pluggy. Em local, a primeira conexão já funciona pelo `onSuccess` (sem webhook).

## Deploy

```bash
npm run build
npm run start    # node .output/server/index.mjs
```

Ou conecte este repositório na Vercel / Cloudflare / Railway e defina as mesmas variáveis de ambiente.

## Se algo falhar

| Erro | Ação |
|------|------|
| Missing SUPABASE_SERVICE_ROLE_KEY | Preencha no `.env` |
| Conexão com banco indisponível | Preencha `PLUGGY_*` e reinicie o `dev` |
| Google não entra | Use celular+senha; configure provider Google no Supabase depois |
| Assistente / PDF mudo | Coloque `OPENAI_API_KEY` |

## Próximos passos de produto

Quando o sandbox Pluggy estiver ok:

1. Testar desconectar no Perfil  
2. Ajustar copy/UX da conexão  
3. Publicar e ligar webhook  
4. Banco real (Open Finance regulado, se o plano Pluggy tiver)  
5. Migrar Supabase para projeto 100% seu (opcional)
