-- Prumo v2: banco novo, conforme o "Compilado de construção" (dez/2026).
-- Apaga todas as tabelas do app anterior e mantém auth.users (os logins).
-- Valores em centavos (bigint); datas do dia em America/Sao_Paulo.

-- 1. Limpeza do app anterior -------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;

do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('drop table if exists public.%I cascade', t.tablename);
  end loop;
end $$;

drop function if exists public.admin_delete_user_data cascade;
drop function if exists public.admin_overview cascade;
drop function if exists public.admin_users cascade;
drop function if exists public.handle_new_user cascade;
drop function if exists public.set_updated_at cascade;

create extension if not exists pgcrypto with schema extensions;

-- 2. Funções de apoio ---------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- 3. Pessoas, consentimentos e canais -----------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  prumo_id text not null unique,
  display_name text check (display_name is null or char_length(display_name) between 2 and 60),
  email text,
  phone_e164 text unique check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  phone_verified_at timestamptz,
  cpf_encrypted text,
  cpf_hash text unique,
  avatar_path text,
  agent text check (agent in ('nick', 'julia')),
  onboarding_step smallint not null default 0,
  onboarding_completed_at timestamptz,
  hide_values boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- ID Prumo: PRM-XXXX-XXXX, sem 0/O/1/I, aleatório.
create or replace function public.gen_prumo_id() returns text
language plpgsql set search_path = '' as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  candidate text;
  i int;
begin
  loop
    candidate := 'PRM-';
    for i in 1..8 loop
      candidate := candidate || substr(alphabet, 1 + floor(random() * 32)::int, 1);
      if i = 4 then candidate := candidate || '-'; end if;
    end loop;
    exit when not exists (select 1 from public.profiles where prumo_id = candidate);
  end loop;
  return candidate;
end $$;

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('termos', 'privacidade', 'open_finance', 'whatsapp', 'compartilhamento')),
  version text not null,
  text_hash text not null,
  details jsonb not null default '{}'::jsonb,
  accepted_at timestamptz not null default now(),
  revoked_at timestamptz
);
create index consents_user_idx on public.consents (user_id, type);

create table public.whatsapp_links (
  phone_e164 text primary key,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  wa_id text,
  opt_in_at timestamptz,
  opt_out_at timestamptz,
  last_inbound_at timestamptz
);

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent text not null check (agent in ('nick', 'julia')),
  channel text not null check (channel in ('app', 'whatsapp')),
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  tool_calls jsonb,
  created_at timestamptz not null default now()
);
create index agent_messages_user_idx on public.agent_messages (user_id, created_at desc);

create table public.notification_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('fatura_vencendo', 'gasto_alto', 'variacao_investimento', 'resumo_diario', 'resumo_semanal', 'banco_reconectar', 'compartilhamento')),
  push boolean not null default true,
  whatsapp boolean not null default false,
  email boolean not null default false,
  threshold_cents bigint,
  quiet_hours jsonb,
  primary key (user_id, type)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  sent_channels text[] not null default '{}',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  push_token text not null unique,
  platform text not null check (platform in ('ios', 'android', 'web')),
  last_seen_at timestamptz not null default now()
);

-- 4. Espelho da Pluggy ------------------------------------------------------------
create table public.pluggy_items (
  id text primary key, -- item.id da Pluggy
  user_id uuid not null references auth.users(id) on delete cascade, -- clientUserId
  connector_id integer,
  connector_name text,
  connector_logo text,
  connector_color text,
  is_open_finance boolean not null default false,
  status text not null default 'UPDATING',
  execution_status text,
  status_detail jsonb,
  last_updated_at timestamptz,
  next_auto_sync_at timestamptz,
  consent_expires_at timestamptz,
  identity_match text check (identity_match in ('match', 'mismatch', 'unavailable')),
  identity_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pluggy_items_user_idx on public.pluggy_items (user_id);
create trigger pluggy_items_updated_at before update on public.pluggy_items
  for each row execute function public.set_updated_at();

create table public.accounts (
  id text primary key, -- account.id da Pluggy
  item_id text not null references public.pluggy_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('BANK', 'CREDIT')),
  subtype text,
  name text,
  number_last4 text,
  balance_cents bigint,
  currency text not null default 'BRL',
  owner_name text,
  tax_number_hash text,
  credit_limit_cents bigint,
  available_limit_cents bigint,
  brand text,
  level text,
  due_date date,
  minimum_payment_cents bigint,
  balance_checked_at timestamptz,
  updated_at timestamptz not null default now()
);
create index accounts_user_idx on public.accounts (user_id);
create index accounts_item_idx on public.accounts (item_id);

create table public.categories (
  id text primary key,
  name text not null,
  icon text not null,
  color text not null,
  sort smallint not null,
  counts_as_spending boolean not null default true
);

create table public.transactions (
  id text primary key, -- transaction.id da Pluggy ou uuid para manual
  account_id text references public.accounts(id) on delete cascade,
  item_id text references public.pluggy_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null,
  local_date date not null,
  description text not null,
  description_raw text,
  amount_cents bigint not null, -- positivo = entrada na conta / compra no cartão
  type text not null check (type in ('DEBIT', 'CREDIT')),
  status text not null default 'POSTED' check (status in ('PENDING', 'POSTED')),
  pluggy_category text,
  pluggy_category_id text,
  category_id text not null default 'outros' references public.categories(id),
  user_category_override boolean not null default false,
  merchant_name text,
  merchant_cnpj text,
  payment_method text,
  counterparty_cpf_hash text,
  installment_number smallint,
  total_installments smallint,
  purchase_date date,
  bill_id text,
  is_internal_transfer boolean not null default false,
  is_card_payment boolean not null default false,
  is_manual boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_user_date_idx on public.transactions (user_id, local_date desc);
create index transactions_account_idx on public.transactions (account_id, local_date desc);
create trigger transactions_updated_at before update on public.transactions
  for each row execute function public.set_updated_at();

create table public.bills (
  id text primary key,
  account_id text not null references public.accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  due_date date not null,
  closing_date date,
  total_cents bigint not null,
  minimum_cents bigint,
  finance_charges jsonb,
  paid boolean
);
create index bills_account_idx on public.bills (account_id, due_date desc);

create table public.investments (
  id text primary key,
  item_id text not null references public.pluggy_items(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  code text,
  type text,
  subtype text,
  issuer text,
  gross_cents bigint not null default 0,
  net_cents bigint,
  original_cents bigint,
  rate numeric,
  rate_type text,
  fixed_annual_rate numeric,
  due_date date,
  status text not null default 'ACTIVE',
  last_value_date date,
  updated_at timestamptz not null default now()
);
create index investments_user_idx on public.investments (user_id);

create table public.investment_transactions (
  id text primary key,
  investment_id text not null references public.investments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  type text,
  date date not null,
  amount_cents bigint not null,
  quantity numeric
);

create table public.recurring_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id text references public.pluggy_items(id) on delete cascade,
  description text not null,
  avg_amount_cents bigint not null,
  frequency text,
  next_date date,
  category_id text references public.categories(id),
  updated_at timestamptz not null default now()
);

create table public.webhook_events (
  event_id text primary key,
  event text not null,
  item_id text,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text
);

create table public.sync_runs (
  id uuid primary key default gen_random_uuid(),
  item_id text not null references public.pluggy_items(id) on delete cascade,
  trigger text not null check (trigger in ('webhook', 'manual', 'job', 'connect')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result text,
  products_synced jsonb,
  error text
);

-- 5. Histórico próprio do Prumo -------------------------------------------------
create table public.balance_snapshots (
  account_id text not null references public.accounts(id) on delete cascade,
  date date not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  balance_cents bigint not null,
  primary key (account_id, date)
);

create table public.investment_snapshots (
  investment_id text not null references public.investments(id) on delete cascade,
  taken_at timestamptz not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  gross_cents bigint not null,
  net_cents bigint,
  source text not null check (source in ('sync', 'diario')),
  primary key (investment_id, taken_at)
);

create table public.investment_flows (
  id uuid primary key default gen_random_uuid(),
  investment_id text not null references public.investments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  amount_cents bigint not null, -- + aporte, - resgate
  inferred boolean not null default false
);
create index investment_flows_idx on public.investment_flows (investment_id, date);

create table public.portfolio_snapshots (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  gross_cents bigint not null,
  net_cents bigint,
  flows_cents bigint not null default 0,
  by_type jsonb not null default '{}'::jsonb,
  primary key (user_id, date)
);

create table public.user_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  screen text not null,
  scope text not null default 'me',
  seen_at timestamptz not null default now(),
  portfolio_gross_cents bigint
);
create index user_visits_idx on public.user_visits (user_id, screen, seen_at desc);

create table public.spend_daily (
  user_id uuid not null references auth.users(id) on delete cascade,
  date date not null,
  category_id text not null references public.categories(id),
  amount_cents bigint not null,
  count integer not null,
  primary key (user_id, date, category_id)
);

create table public.category_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  match_text text,
  match_cnpj text,
  category_id text not null references public.categories(id),
  pluggy_rule_id text,
  created_at timestamptz not null default now(),
  check (match_text is not null or match_cnpj is not null)
);

create table public.budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null references public.categories(id),
  monthly_limit_cents bigint not null check (monthly_limit_cents > 0),
  primary key (user_id, category_id)
);

create table public.cdi_daily (
  date date primary key,
  rate_percent numeric not null -- taxa do dia, % (série 12 do Banco Central)
);

-- 6. Conta compartilhada ------------------------------------------------------------
create table public.share_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  offer_reciprocal boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'expired', 'canceled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  decided_at timestamptz,
  check (requester_id <> owner_id)
);
create index share_requests_owner_idx on public.share_requests (owner_id, status);
create index share_requests_requester_idx on public.share_requests (requester_id, created_at desc);

create table public.share_grants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  permissions text[] not null check (permissions <@ array['saldos', 'cartoes', 'gastos', 'investimentos']),
  excluded_item_ids text[] not null default '{}',
  status text not null default 'active' check (status in ('active', 'revoked')),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null,
  check (owner_id <> reader_id)
);
create unique index share_grants_active_idx on public.share_grants (owner_id, reader_id) where status = 'active';

create table public.share_blocks (
  owner_id uuid not null references auth.users(id) on delete cascade,
  blocked_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, blocked_user_id)
);

create table public.share_audit_log (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  reader_id uuid not null references auth.users(id) on delete cascade,
  resource text not null,
  channel text not null default 'app',
  at timestamptz not null default now()
);

-- 7. Quem pode ler o quê ---------------------------------------------------------------
create or replace function public.can_read(owner uuid, permission text, item text default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select owner = (select auth.uid())
    or exists (
      select 1 from public.share_grants g
      where g.owner_id = owner
        and g.reader_id = (select auth.uid())
        and g.status = 'active'
        and permission = any (g.permissions)
        and (item is null or not (item = any (g.excluded_item_ids)))
    )
    and not exists (
      select 1 from public.pluggy_items i
      where item is not null and i.id = item and i.identity_match = 'mismatch' and owner <> (select auth.uid())
    )
$$;

-- Nome e foto das pessoas com quem há compartilhamento ou convite (nunca CPF, e-mail ou celular).
create or replace function public.share_people()
returns table (user_id uuid, prumo_id text, display_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.user_id, p.prumo_id, p.display_name, p.avatar_path
  from public.profiles p
  where p.user_id in (
    select owner_id from public.share_grants where reader_id = (select auth.uid()) and status = 'active'
    union select reader_id from public.share_grants where owner_id = (select auth.uid()) and status = 'active'
    union select requester_id from public.share_requests where owner_id = (select auth.uid()) and status = 'pending'
    union select owner_id from public.share_requests where requester_id = (select auth.uid()) and status = 'approved'
  )
$$;

-- 8. RLS ---------------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.whatsapp_links enable row level security;
alter table public.agent_messages enable row level security;
alter table public.notification_settings enable row level security;
alter table public.notifications enable row level security;
alter table public.devices enable row level security;
alter table public.pluggy_items enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.bills enable row level security;
alter table public.investments enable row level security;
alter table public.investment_transactions enable row level security;
alter table public.recurring_payments enable row level security;
alter table public.webhook_events enable row level security;
alter table public.sync_runs enable row level security;
alter table public.balance_snapshots enable row level security;
alter table public.investment_snapshots enable row level security;
alter table public.investment_flows enable row level security;
alter table public.portfolio_snapshots enable row level security;
alter table public.user_visits enable row level security;
alter table public.spend_daily enable row level security;
alter table public.category_rules enable row level security;
alter table public.budgets enable row level security;
alter table public.cdi_daily enable row level security;
alter table public.share_requests enable row level security;
alter table public.share_grants enable row level security;
alter table public.share_blocks enable row level security;
alter table public.share_audit_log enable row level security;

-- Dono lê e edita o que é seu. CPF e escrita sensível passam pelo servidor.
create policy "own profile read" on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy "own profile update" on public.profiles for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own consents" on public.consents for select to authenticated using (user_id = (select auth.uid()));
create policy "own whatsapp" on public.whatsapp_links for select to authenticated using (user_id = (select auth.uid()));
create policy "own agent messages" on public.agent_messages for select to authenticated using (user_id = (select auth.uid()));
create policy "own notification settings" on public.notification_settings for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own notifications" on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy "own notifications read mark" on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own devices" on public.devices for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own visits read" on public.user_visits for select to authenticated using (user_id = (select auth.uid()));
create policy "own rules" on public.category_rules for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own budgets" on public.budgets for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "categories read" on public.categories for select to authenticated using (true);
create policy "cdi read" on public.cdi_daily for select to authenticated using (true);

-- Dados bancários: dono ou leitor com permissão (conta compartilhada).
create policy "items read" on public.pluggy_items for select to authenticated
  using (user_id = (select auth.uid()) or public.can_read(user_id, 'saldos', id) or public.can_read(user_id, 'cartoes', id) or public.can_read(user_id, 'gastos', id) or public.can_read(user_id, 'investimentos', id));
create policy "accounts read" on public.accounts for select to authenticated
  using (public.can_read(user_id, case when type = 'CREDIT' then 'cartoes' else 'saldos' end, item_id));
create policy "transactions read" on public.transactions for select to authenticated
  using (public.can_read(user_id, 'gastos', item_id));
create policy "transactions own recategorize" on public.transactions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "bills read" on public.bills for select to authenticated using (public.can_read(user_id, 'cartoes'));
create policy "investments read" on public.investments for select to authenticated using (public.can_read(user_id, 'investimentos', item_id));
create policy "investment tx read" on public.investment_transactions for select to authenticated using (public.can_read(user_id, 'investimentos'));
create policy "recurring read" on public.recurring_payments for select to authenticated using (public.can_read(user_id, 'gastos', item_id));
create policy "balance snapshots read" on public.balance_snapshots for select to authenticated using (public.can_read(user_id, 'saldos'));
create policy "investment snapshots read" on public.investment_snapshots for select to authenticated using (public.can_read(user_id, 'investimentos'));
create policy "investment flows read" on public.investment_flows for select to authenticated using (public.can_read(user_id, 'investimentos'));
create policy "portfolio read" on public.portfolio_snapshots for select to authenticated using (public.can_read(user_id, 'investimentos'));
create policy "spend daily read" on public.spend_daily for select to authenticated using (public.can_read(user_id, 'gastos'));
create policy "sync runs read" on public.sync_runs for select to authenticated
  using (exists (select 1 from public.pluggy_items i where i.id = item_id and i.user_id = (select auth.uid())));

-- Compartilhamento: cada lado vê o que lhe diz respeito; criação e decisão passam pelo servidor.
create policy "requests read" on public.share_requests for select to authenticated
  using (owner_id = (select auth.uid()) or requester_id = (select auth.uid()));
create policy "grants read" on public.share_grants for select to authenticated
  using (owner_id = (select auth.uid()) or reader_id = (select auth.uid()));
create policy "blocks read" on public.share_blocks for select to authenticated using (owner_id = (select auth.uid()));
create policy "audit read" on public.share_audit_log for select to authenticated using (owner_id = (select auth.uid()));

-- O usuário só pode mudar no próprio perfil o que é seguro: nome, foto, agente, passo e esconder valores.
revoke update on public.profiles from authenticated;
grant update (display_name, avatar_path, agent, onboarding_step, hide_values) on public.profiles to authenticated;
revoke update on public.transactions from authenticated;
grant update (category_id, user_category_override) on public.transactions to authenticated;

-- 9. Agregado de gastos ------------------------------------------------------------------
-- Recalcula spend_daily de um usuário a partir de uma data. Regras de "o que é gasto" do compilado.
create or replace function public.refresh_spend_daily(target_user uuid, from_date date)
returns void language sql security definer set search_path = '' as $$
  delete from public.spend_daily where user_id = target_user and date >= from_date;
  insert into public.spend_daily (user_id, date, category_id, amount_cents, count)
  select t.user_id, t.local_date, t.category_id, sum(t.amount_cents)::bigint, count(*)::int
  from (
    select tr.user_id, tr.local_date, tr.category_id,
      case when a.type = 'CREDIT' then tr.amount_cents else -tr.amount_cents end as amount_cents
    from public.transactions tr
    left join public.accounts a on a.id = tr.account_id
    left join public.pluggy_items i on i.id = tr.item_id
    join public.categories c on c.id = tr.category_id
    where tr.user_id = target_user
      and tr.local_date >= from_date
      and tr.status = 'POSTED'
      and not tr.is_card_payment
      and c.counts_as_spending
      and coalesce(i.identity_match, 'match') <> 'mismatch'
      and (a.type = 'CREDIT' or tr.type = 'DEBIT' or tr.is_manual)
  ) t
  group by t.user_id, t.local_date, t.category_id
  having sum(t.amount_cents) <> 0;
$$;
revoke execute on function public.refresh_spend_daily(uuid, date) from public, anon, authenticated;

-- 10. Perfil criado junto com o login -----------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, prumo_id, email)
  values (new.id, public.gen_prumo_id(), new.email)
  on conflict (user_id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Logins que já existiam ganham perfil novo e refazem o onboarding.
insert into public.profiles (user_id, prumo_id, email)
select u.id, public.gen_prumo_id(), u.email from auth.users u
on conflict (user_id) do nothing;

-- 11. Categorias do Prumo -------------------------------------------------------------------
insert into public.categories (id, name, icon, color, sort, counts_as_spending) values
  ('alimentacao', 'Alimentação', 'utensils', 'lima', 1, true),
  ('mercado', 'Mercado', 'shopping-cart', 'violeta', 2, true),
  ('transporte', 'Transporte', 'car', 'coral', 3, true),
  ('moradia', 'Moradia', 'home', 'lilas', 4, true),
  ('saude', 'Saúde', 'heart-pulse', 'lima-suave', 5, true),
  ('educacao', 'Educação', 'graduation-cap', 'violeta-suave', 6, true),
  ('compras', 'Compras', 'shopping-bag', 'coral-suave', 7, true),
  ('assinaturas', 'Assinaturas', 'repeat', 'lilas-suave', 8, true),
  ('lazer', 'Lazer', 'party-popper', 'lima', 9, true),
  ('servicos', 'Serviços', 'wrench', 'violeta', 10, true),
  ('impostos', 'Impostos e taxas', 'landmark', 'coral', 11, true),
  ('seguros', 'Seguros', 'shield', 'lilas', 12, true),
  ('emprestimos', 'Empréstimos', 'hand-coins', 'coral-suave', 13, true),
  ('doacoes', 'Doações e apostas', 'gift', 'violeta-suave', 14, true),
  ('outros', 'Outros', 'circle-ellipsis', 'nevoa', 15, true),
  ('receitas', 'Receitas', 'arrow-down-left', 'lima', 90, false),
  ('investimentos', 'Investimentos', 'trending-up', 'violeta', 91, false),
  ('transferencias', 'Transferências', 'arrow-left-right', 'nevoa', 92, false),
  ('pagamento_fatura', 'Pagamento de fatura', 'credit-card', 'nevoa', 93, false);

-- 12. Fotos de perfil -----------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;

create policy "avatar own write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar own update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatar read own or shared" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.share_people() sp where sp.user_id::text = (storage.foldername(name))[1])
  ));

-- 13. Tempo real para a tela Sincronizando ----------------------------------------------------
alter publication supabase_realtime add table public.pluggy_items;

-- 14. Quem pode chamar as funções -------------------------------------------------------------
revoke execute on function public.can_read(uuid, text, text) from public, anon;
grant execute on function public.can_read(uuid, text, text) to authenticated;
revoke execute on function public.share_people() from public, anon;
grant execute on function public.share_people() to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.gen_prumo_id() from public, anon, authenticated;
