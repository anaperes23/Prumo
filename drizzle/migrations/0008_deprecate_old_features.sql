COMMENT ON TABLE public.exchange_purchases IS 'DEPRECATED: feature removed from the app in Dec 2026';
COMMENT ON TABLE public.exchange_goals IS 'DEPRECATED: feature removed from the app in Dec 2026';
COMMENT ON TABLE public.purchase_decisions IS 'DEPRECATED: feature removed from the app in Dec 2026';
COMMENT ON TABLE public.saving_records IS 'DEPRECATED: feature removed from the app in Dec 2026';
COMMENT ON TABLE public.saving_rules IS 'DEPRECATED: feature removed from the app in Dec 2026';

DELETE FROM public.feature_settings WHERE code IN ('compras', 'economia', 'cambio', 'padroes', 'poupanca');