CREATE TABLE public.app_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  visitor_id text NOT NULL CHECK (char_length(visitor_id) BETWEEN 8 AND 64),
  path text NOT NULL CHECK (char_length(path) BETWEEN 1 AND 120),
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT INSERT ON public.app_visits TO anon, authenticated;
GRANT ALL ON public.app_visits TO service_role;

ALTER TABLE public.app_visits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Visitors record anonymous visits"
ON public.app_visits FOR INSERT TO anon
WITH CHECK (user_id IS NULL);

CREATE POLICY "Signed-in people record their own visits"
ON public.app_visits FOR INSERT TO authenticated
WITH CHECK (user_id = (select auth.uid()));

CREATE INDEX app_visits_created_at_idx ON public.app_visits (created_at DESC);
CREATE INDEX app_visits_user_id_idx ON public.app_visits (user_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.admin_overview(_days integer)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH recent AS (
    SELECT * FROM public.app_visits
    WHERE created_at >= now() - make_interval(days => _days)
  )
  SELECT jsonb_build_object(
    'days', _days,
    'total_users', (SELECT count(*) FROM auth.users),
    'disabled_users', (SELECT count(*) FROM auth.users WHERE banned_until IS NOT NULL AND banned_until > now()),
    'new_users', (SELECT count(*) FROM auth.users WHERE created_at >= now() - make_interval(days => _days)),
    'active_users', (SELECT count(DISTINCT user_id) FROM recent WHERE user_id IS NOT NULL),
    'visits', (SELECT count(*) FROM recent),
    'anonymous_visits', (SELECT count(*) FROM recent WHERE user_id IS NULL),
    'anonymous_visitors', (
      SELECT count(*) FROM (
        SELECT visitor_id FROM recent GROUP BY visitor_id HAVING bool_and(user_id IS NULL)
      ) v
    ),
    'paths', COALESCE((
      SELECT jsonb_agg(p ORDER BY p.visits DESC) FROM (
        SELECT path,
               count(*) AS visits,
               count(DISTINCT user_id) AS people,
               count(*) FILTER (WHERE user_id IS NULL) AS anonymous_visits
        FROM recent GROUP BY path
      ) p
    ), '[]'::jsonb),
    'daily', COALESCE((
      SELECT jsonb_agg(d ORDER BY d.day) FROM (
        SELECT to_char((created_at AT TIME ZONE 'America/Sao_Paulo')::date, 'YYYY-MM-DD') AS day,
               count(*) AS visits,
               count(DISTINCT visitor_id) AS visitors,
               count(*) FILTER (WHERE user_id IS NULL) AS anonymous_visits
        FROM recent GROUP BY 1
      ) d
    ), '[]'::jsonb)
  )
$$;

CREATE OR REPLACE FUNCTION public.admin_users()
RETURNS TABLE (
  id uuid,
  email text,
  display_name text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  email_confirmed boolean,
  disabled boolean,
  onboarding_done boolean,
  bank_codes text[],
  visits bigint,
  last_visit_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT u.id,
         u.email::text,
         p.display_name,
         u.created_at,
         u.last_sign_in_at,
         u.email_confirmed_at IS NOT NULL,
         u.banned_until IS NOT NULL AND u.banned_until > now(),
         p.onboarding_done_at IS NOT NULL,
         COALESCE((SELECT array_agg(b.bank_code) FROM public.bank_connections b WHERE b.user_id = u.id), '{}'),
         (SELECT count(*) FROM public.app_visits v WHERE v.user_id = u.id),
         (SELECT max(v.created_at) FROM public.app_visits v WHERE v.user_id = u.id)
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.id = u.id
  ORDER BY u.created_at DESC
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_user_data(_user_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  DELETE FROM public.saving_records WHERE user_id = _user_id;
  DELETE FROM public.saving_rules WHERE user_id = _user_id;
  DELETE FROM public.exchange_purchases WHERE user_id = _user_id;
  DELETE FROM public.exchange_goals WHERE user_id = _user_id;
  DELETE FROM public.purchase_decisions WHERE user_id = _user_id;
  DELETE FROM public.category_overrides WHERE user_id = _user_id;
  DELETE FROM public.bank_connections WHERE user_id = _user_id;
  DELETE FROM public.app_visits WHERE user_id = _user_id;
$$;

REVOKE EXECUTE ON FUNCTION public.admin_overview(integer) FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_users() FROM public, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_delete_user_data(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_overview(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_users() TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_user_data(uuid) TO service_role;