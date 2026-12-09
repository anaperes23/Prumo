CREATE TABLE public.panel_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL,
  user_id uuid,
  bank_code text,
  file_kind text,
  delivered boolean NOT NULL DEFAULT false,
  response_status integer,
  failure text,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.panel_events IS 'Notices sent to the management panel and whether each one arrived. No balances or entries.';
CREATE INDEX panel_events_created_at_idx ON public.panel_events (created_at DESC);
CREATE INDEX panel_events_user_id_idx ON public.panel_events (user_id);
GRANT ALL ON public.panel_events TO service_role;
ALTER TABLE public.panel_events ENABLE ROW LEVEL SECURITY;