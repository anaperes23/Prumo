CREATE TABLE public.statement_uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  bank_code text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('conta', 'fatura')),
  file_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.statement_uploads TO authenticated;
GRANT ALL ON public.statement_uploads TO service_role;
ALTER TABLE public.statement_uploads ENABLE ROW LEVEL SECURITY;
CREATE INDEX statement_uploads_user_id_idx ON public.statement_uploads (user_id);
CREATE POLICY "Users read own statement uploads" ON public.statement_uploads FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users add own statement uploads" ON public.statement_uploads FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users delete own statement uploads" ON public.statement_uploads FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE TABLE public.statement_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  upload_id uuid NOT NULL REFERENCES public.statement_uploads(id) ON DELETE CASCADE,
  bank_code text NOT NULL,
  entry_date date NOT NULL,
  description text NOT NULL,
  merchant text NOT NULL,
  category text NOT NULL DEFAULT 'Outros',
  amount numeric NOT NULL CHECK (amount > 0),
  kind text NOT NULL CHECK (kind IN ('gasto', 'entrada')),
  method text NOT NULL CHECK (method IN ('Crédito', 'Débito', 'Pix')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.statement_entries TO authenticated;
GRANT ALL ON public.statement_entries TO service_role;
ALTER TABLE public.statement_entries ENABLE ROW LEVEL SECURITY;
CREATE INDEX statement_entries_user_id_idx ON public.statement_entries (user_id);
CREATE INDEX statement_entries_upload_id_idx ON public.statement_entries (upload_id);
CREATE POLICY "Users read own statement entries" ON public.statement_entries FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Users add own statement entries" ON public.statement_entries FOR INSERT TO authenticated WITH CHECK (
  (SELECT auth.uid()) = user_id AND EXISTS (
    SELECT 1 FROM public.statement_uploads u WHERE u.id = statement_entries.upload_id AND u.user_id = (SELECT auth.uid())
  )
);
CREATE POLICY "Users delete own statement entries" ON public.statement_entries FOR DELETE TO authenticated USING ((SELECT auth.uid()) = user_id);

CREATE OR REPLACE FUNCTION public.admin_delete_user_data(_user_id uuid)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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