CREATE TABLE public.cut_choices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  code text NOT NULL,
  status text NOT NULL CHECK (status IN ('plano', 'dispensado')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cut_choices TO authenticated;
GRANT ALL ON public.cut_choices TO service_role;
ALTER TABLE public.cut_choices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own cut choices" ON public.cut_choices FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users add own cut choices" ON public.cut_choices FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users change own cut choices" ON public.cut_choices FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users delete own cut choices" ON public.cut_choices FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.money_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 60),
  target numeric NOT NULL CHECK (target > 0),
  saved numeric NOT NULL DEFAULT 0 CHECK (saved >= 0),
  monthly numeric NOT NULL DEFAULT 0 CHECK (monthly >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.money_goals TO authenticated;
GRANT ALL ON public.money_goals TO service_role;
ALTER TABLE public.money_goals ENABLE ROW LEVEL SECURITY;
CREATE INDEX money_goals_user_id_idx ON public.money_goals (user_id);
CREATE POLICY "Users read own goals" ON public.money_goals FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users add own goals" ON public.money_goals FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users change own goals" ON public.money_goals FOR UPDATE TO authenticated USING ((SELECT auth.uid()) = user_id) WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users delete own goals" ON public.money_goals FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.assistant_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  kind text NOT NULL CHECK (kind IN ('gasto', 'lembrete')),
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 200),
  amount numeric CHECK (amount IS NULL OR amount > 0),
  category text NOT NULL DEFAULT 'Outros',
  day date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.assistant_notes TO authenticated;
GRANT ALL ON public.assistant_notes TO service_role;
ALTER TABLE public.assistant_notes ENABLE ROW LEVEL SECURITY;
CREATE INDEX assistant_notes_user_id_idx ON public.assistant_notes (user_id);
CREATE POLICY "Users read own notes" ON public.assistant_notes FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users add own notes" ON public.assistant_notes FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users delete own notes" ON public.assistant_notes FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

ALTER TABLE public.profiles
  ADD COLUMN loan_swap_offer text,
  ADD COLUMN loan_swap_opened_at timestamptz,
  ADD COLUMN loan_swap_accepted_at timestamptz,
  ADD COLUMN loan_swap_hidden boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.admin_delete_user_data(_user_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  DELETE FROM public.cut_choices WHERE user_id = _user_id;
  DELETE FROM public.money_goals WHERE user_id = _user_id;
  DELETE FROM public.assistant_notes WHERE user_id = _user_id;
  DELETE FROM public.statement_uploads WHERE user_id = _user_id;
  DELETE FROM public.saving_records WHERE user_id = _user_id;
  DELETE FROM public.saving_rules WHERE user_id = _user_id;
  DELETE FROM public.exchange_purchases WHERE user_id = _user_id;
  DELETE FROM public.exchange_goals WHERE user_id = _user_id;
  DELETE FROM public.purchase_decisions WHERE user_id = _user_id;
  DELETE FROM public.category_overrides WHERE user_id = _user_id;
  DELETE FROM public.bank_connections WHERE user_id = _user_id;
  DELETE FROM public.app_visits WHERE user_id = _user_id;
$function$;