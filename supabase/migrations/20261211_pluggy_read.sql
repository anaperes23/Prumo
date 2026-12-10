-- Leitura das tabelas da Pluggy pelo app (só as linhas da pessoa logada).
-- Rode este arquivo no SQL editor do Supabase se o app não enxergar contas, lançamentos ou investimentos.

grant select on table public.accounts to authenticated;
grant select on table public.transactions to authenticated;
grant select on table public.investments to authenticated;
grant select on table public.pluggy_items to authenticated;
grant select on table public.investment_snapshots to authenticated;

alter table public.accounts enable row level security;
alter table public.transactions enable row level security;
alter table public.investments enable row level security;
alter table public.pluggy_items enable row level security;
alter table public.investment_snapshots enable row level security;

drop policy if exists accounts_select_own on public.accounts;
create policy accounts_select_own on public.accounts
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists transactions_select_own on public.transactions;
create policy transactions_select_own on public.transactions
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists investments_select_own on public.investments;
create policy investments_select_own on public.investments
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists pluggy_items_select_own on public.pluggy_items;
create policy pluggy_items_select_own on public.pluggy_items
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists snapshots_select_own on public.investment_snapshots;
create policy snapshots_select_own on public.investment_snapshots
  for select to authenticated
  using (
    exists (
      select 1
      from public.investments
      where investments.id = investment_snapshots.investment_id
        and investments.user_id = auth.uid()
    )
  );
