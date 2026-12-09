ALTER TABLE public.profiles
  ADD COLUMN secretary text CHECK (secretary IN ('nick', 'julia')),
  ADD COLUMN identity text CHECK (identity IN ('homem', 'mulher', 'nao_informar')),
  ADD COLUMN goals text[] NOT NULL DEFAULT '{}',
  ADD COLUMN monthly_income numeric(12,2) CHECK (monthly_income >= 0),
  ADD COLUMN income_day smallint CHECK (income_day BETWEEN 1 AND 31),
  ADD COLUMN monthly_reserve numeric(12,2) NOT NULL DEFAULT 0 CHECK (monthly_reserve >= 0),
  ADD COLUMN message_time text NOT NULL DEFAULT '08:00',
  ADD COLUMN message_frequency text NOT NULL DEFAULT 'diaria' CHECK (message_frequency IN ('diaria', 'dias_uteis', 'semanal')),
  ADD COLUMN whatsapp_number text,
  ADD COLUMN whatsapp_consent_at timestamptz,
  ADD COLUMN onboarding_done_at timestamptz,
  ADD COLUMN purchase_wait_threshold numeric(12,2) NOT NULL DEFAULT 200 CHECK (purchase_wait_threshold >= 0),
  ADD COLUMN patterns_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN pattern_warning boolean NOT NULL DEFAULT false;

CREATE TABLE public.purchase_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  item text NOT NULL,
  price numeric(12,2) NOT NULL CHECK (price > 0),
  source text NOT NULL DEFAULT 'texto' CHECK (source IN ('texto', 'audio', 'foto', 'link')),
  note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'em_espera' CHECK (status IN ('em_espera', 'comprado', 'desistiu')),
  wait_until timestamptz,
  postponed_count integer NOT NULL DEFAULT 0,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX purchase_decisions_user_id_idx ON public.purchase_decisions (user_id, created_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_decisions TO authenticated;
GRANT ALL ON public.purchase_decisions TO service_role;
ALTER TABLE public.purchase_decisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own purchase decisions" ON public.purchase_decisions FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own purchase decisions" ON public.purchase_decisions FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own purchase decisions" ON public.purchase_decisions FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own purchase decisions" ON public.purchase_decisions FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.exchange_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  target_usd numeric(12,2) NOT NULL CHECK (target_usd > 0),
  range_min numeric(8,4) NOT NULL CHECK (range_min > 0),
  range_max numeric(8,4) NOT NULL CHECK (range_max > 0),
  frequency text NOT NULL DEFAULT 'diaria' CHECK (frequency IN ('diaria', 'semanal')),
  last_alert_on date,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (range_max >= range_min)
);
CREATE INDEX exchange_goals_user_id_idx ON public.exchange_goals (user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exchange_goals TO authenticated;
GRANT ALL ON public.exchange_goals TO service_role;
ALTER TABLE public.exchange_goals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own exchange goals" ON public.exchange_goals FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own exchange goals" ON public.exchange_goals FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own exchange goals" ON public.exchange_goals FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own exchange goals" ON public.exchange_goals FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.exchange_purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  goal_id uuid NOT NULL REFERENCES public.exchange_goals(id) ON DELETE CASCADE,
  usd_amount numeric(12,2) NOT NULL CHECK (usd_amount > 0),
  rate numeric(8,4) NOT NULL CHECK (rate > 0),
  bought_on date NOT NULL DEFAULT current_date,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX exchange_purchases_user_id_idx ON public.exchange_purchases (user_id);
CREATE INDEX exchange_purchases_goal_id_idx ON public.exchange_purchases (goal_id);
GRANT SELECT, INSERT, DELETE ON public.exchange_purchases TO authenticated;
GRANT ALL ON public.exchange_purchases TO service_role;
ALTER TABLE public.exchange_purchases ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own exchange purchases" ON public.exchange_purchases FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own exchange purchases" ON public.exchange_purchases FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.exchange_goals g WHERE g.id = goal_id AND g.user_id = (select auth.uid())));
CREATE POLICY "Users delete own exchange purchases" ON public.exchange_purchases FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.category_overrides (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  merchant text NOT NULL,
  category text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, merchant)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.category_overrides TO authenticated;
GRANT ALL ON public.category_overrides TO service_role;
ALTER TABLE public.category_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own category overrides" ON public.category_overrides FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own category overrides" ON public.category_overrides FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own category overrides" ON public.category_overrides FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own category overrides" ON public.category_overrides FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.saving_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  merchant text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, merchant)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.saving_rules TO authenticated;
GRANT ALL ON public.saving_rules TO service_role;
ALTER TABLE public.saving_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own saving rules" ON public.saving_rules FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own saving rules" ON public.saving_rules FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own saving rules" ON public.saving_rules FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users delete own saving rules" ON public.saving_rules FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.saving_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  rule_id uuid NOT NULL REFERENCES public.saving_rules(id) ON DELETE CASCADE,
  day date NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule_id, day)
);
CREATE INDEX saving_records_user_id_idx ON public.saving_records (user_id);
GRANT SELECT, INSERT, DELETE ON public.saving_records TO authenticated;
GRANT ALL ON public.saving_records TO service_role;
ALTER TABLE public.saving_records ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own saving records" ON public.saving_records FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users add own saving records" ON public.saving_records FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id AND EXISTS (SELECT 1 FROM public.saving_rules r WHERE r.id = rule_id AND r.user_id = (select auth.uid())));
CREATE POLICY "Users delete own saving records" ON public.saving_records FOR DELETE TO authenticated USING ((select auth.uid()) = user_id);