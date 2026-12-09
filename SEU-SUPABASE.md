# Ligar o Prumo ao seu Supabase (sem créditos Lovable)

O `.env` **não usa mais** o backend `*.lovable.cloud`.  
Você preenche com o projeto que está logado no Chrome em [supabase.com/dashboard](https://supabase.com/dashboard).

## 1. Copiar as keys (2 minutos)

No dashboard Supabase → projeto certo → **Project Settings** (engrenagem) → **API**:

| No dashboard | No `.env` |
|--------------|-----------|
| Project URL (`https://xxxxx.supabase.co`) | `SUPABASE_URL` e `VITE_SUPABASE_URL` |
| Reference ID (ex.: `abcdefghij`) | `SUPABASE_PROJECT_ID` e `VITE_SUPABASE_PROJECT_ID` |
| `anon` `public` / publishable | `SUPABASE_PUBLISHABLE_KEY` e `VITE_SUPABASE_PUBLISHABLE_KEY` |
| `service_role` `secret` (Reveal) | `SUPABASE_SERVICE_ROLE_KEY` |

Keys antigas começam com `eyJ...`. Keys novas podem ser `sb_publishable_...` e `sb_secret_...`. As duas formas servem.

**Não commite** o `.env`. A `service_role` é senha de root do banco.

## 2. Criar as tabelas do Prumo

Projeto **novo** vem vazio. Rode os SQL em ordem:

**SQL Editor** no Supabase → New query → cole o conteúdo de cada arquivo → Run:

```text
drizzle/migrations/0000_create_profiles_and_bank_connections.sql
drizzle/migrations/0001_secretary_features_p0_p1.sql
drizzle/migrations/0002_admin_panel_visits_and_reports.sql
drizzle/migrations/0003_statement_uploads.sql
drizzle/migrations/0004_feature_settings.sql
drizzle/migrations/0005_profile_fixed_daily_limit.sql
drizzle/migrations/0006_remodel_cuts_goals_notes.sql
drizzle/migrations/0007_goal_leftover_month.sql
drizzle/migrations/0008_deprecate_old_features.sql
drizzle/migrations/0009_large_statement_files.sql
drizzle/migrations/0010_statement_facts.sql
drizzle/migrations/0011_panel_events.sql
drizzle/migrations/0012_pluggy_bank_link.sql
```

Se algum `CREATE` falhar porque já existe, tudo bem pular esse trecho. Se for banco zerado, rode todos na ordem.

## 3. Auth (login celular + senha)

O Prumo usa e-mail interno derivado do telefone (`toAccountEmail`).

Em **Authentication → Providers**:

- **Email** habilitado
- Se possível, **Confirm email** desligado em desenvolvimento (o app foi feito com auto-confirm no Lovable)

**Authentication → URL Configuration**:

- Site URL: `http://localhost:3000`
- Redirect URLs: `http://localhost:3000/**` (e depois o domínio de produção)

Google só depois, se quiser: Provider Google + Client ID/Secret do Google Cloud.

## 4. Subir o app

```bash
cd prumo
# .env já preenchido com as 3 keys + URL
npm install
npm run dev
```

Abra `http://localhost:3000` → criar conta com celular + senha → testar.

## 5. O que muda em relação ao Lovable

| Antes | Agora |
|-------|--------|
| Banco no Lovable Cloud | Seu projeto Supabase |
| Gasta Run credits Lovable | Não gasta crédito Lovable no banco |
| Dados de teste do Lovable | Banco novo (vazio até você cadastrar) |
| service_role no Lovable | service_role no seu dashboard |

## Me envie (se quiser que eu preencha o `.env` por você)

Pode colar **só** (em mensagem privada / aqui):

1. Project URL  
2. Reference ID  
3. anon/publishable key  

A **service_role** pode colar só se aceitar o risco, ou colocar você mesmo no `.env` sem mandar no chat.
