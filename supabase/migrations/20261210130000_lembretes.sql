-- Lembretes criados na conversa com o agente (Nick ou Julia). Aditivo: não mexe em nada que existe.
-- As anotações de gasto usam public.transactions com is_manual = true; a conversa usa public.agent_messages.
create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  due_date date not null,
  due_time time not null default '09:00',
  monthly_day smallint check (monthly_day is null or monthly_day between 1 and 28),
  amount_cents bigint,
  done_at timestamptz,
  source_message_id uuid references public.agent_messages(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists reminders_user_due on public.reminders (user_id, due_date) where done_at is null;

alter table public.reminders enable row level security;
create policy "own reminders" on public.reminders for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- O app marca a proposta do agente como confirmada ou descartada direto na mensagem.
create index if not exists agent_messages_user_created on public.agent_messages (user_id, created_at desc);
