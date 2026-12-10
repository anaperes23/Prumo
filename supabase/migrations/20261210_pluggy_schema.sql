-- Prumo: novo schema para Pluggy
-- Tabelas principais: pluggy_items, accounts, transactions, investments

create table if not exists pluggy_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  pluggy_item_id text not null unique,
  connector_name text,
  status text default 'syncing',
  identity_match text,
  identity_checked_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid references pluggy_items(id) on delete cascade,
  pluggy_account_id text not null unique,
  type text not null,
  subtype text,
  name text,
  number text,
  balance_cents bigint,
  credit_limit_cents bigint,
  due_date date,
  updated_at timestamptz default now()
);

create table if not exists transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid references accounts(id) on delete cascade,
  pluggy_transaction_id text unique,
  date date not null,
  description text,
  amount_cents bigint not null,
  type text,
  status text,
  category text,
  is_internal_transfer boolean default false,
  created_at timestamptz default now()
);

create table if not exists investments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item_id uuid references pluggy_items(id) on delete cascade,
  pluggy_investment_id text not null unique,
  name text,
  type text,
  subtype text,
  balance_cents bigint,
  amount_original_cents bigint,
  status text default 'ACTIVE',
  updated_at timestamptz default now()
);

create table if not exists investment_snapshots (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid references investments(id) on delete cascade,
  taken_at timestamptz default now(),
  gross_cents bigint,
  net_cents bigint,
  source text
);

alter table profiles add column if not exists prumo_id text unique;
alter table profiles add column if not exists cpf_encrypted text;
alter table profiles add column if not exists cpf_hash text;
alter table profiles add column if not exists agent text default 'julia';
alter table profiles add column if not exists onboarding_step int default 0;

create index if not exists accounts_user on accounts(user_id);
create index if not exists transactions_user_date on transactions(user_id, date);
create index if not exists investments_user on investments(user_id);
