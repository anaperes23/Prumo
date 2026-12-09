CREATE TABLE public.feature_settings (
  code text PRIMARY KEY,
  enabled boolean NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.feature_settings TO authenticated;
GRANT ALL ON public.feature_settings TO service_role;
ALTER TABLE public.feature_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in people can read feature settings"
ON public.feature_settings FOR SELECT TO authenticated USING (true);