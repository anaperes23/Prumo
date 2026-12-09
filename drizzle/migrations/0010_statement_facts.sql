ALTER TABLE public.statement_uploads
  ADD COLUMN closing_balance numeric,
  ADD COLUMN balance_date date,
  ADD COLUMN invoice_total numeric,
  ADD COLUMN due_date date,
  ADD COLUMN card_limit numeric,
  ADD COLUMN card_name text,
  ADD COLUMN card_last_digits text;

COMMENT ON TABLE public.bank_connections IS 'DEPRECATED: the banks of an account are the ones of its statement_uploads';

CREATE OR REPLACE FUNCTION public.admin_users()
 RETURNS TABLE(id uuid, email text, display_name text, created_at timestamp with time zone, last_sign_in_at timestamp with time zone, email_confirmed boolean, disabled boolean, onboarding_done boolean, bank_codes text[], visits bigint, last_visit_at timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT u.id,
         u.email::text,
         p.display_name,
         u.created_at,
         u.last_sign_in_at,
         u.email_confirmed_at IS NOT NULL,
         u.banned_until IS NOT NULL AND u.banned_until > now(),
         p.onboarding_done_at IS NOT NULL,
         COALESCE((SELECT array_agg(DISTINCT s.bank_code) FROM public.statement_uploads s WHERE s.user_id = u.id), '{}'),
         (SELECT count(*) FROM public.app_visits v WHERE v.user_id = u.id),
         (SELECT max(v.created_at) FROM public.app_visits v WHERE v.user_id = u.id)
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY u.created_at DESC
$function$;