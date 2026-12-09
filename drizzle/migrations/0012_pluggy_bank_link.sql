ALTER TABLE public.statement_uploads
  ADD COLUMN pluggy_item_id text,
  ADD COLUMN pluggy_account_id text;
CREATE UNIQUE INDEX statement_uploads_pluggy_account_key ON public.statement_uploads (user_id, pluggy_account_id);
CREATE INDEX statement_uploads_pluggy_item_idx ON public.statement_uploads (pluggy_item_id);

ALTER TABLE public.statement_entries ADD COLUMN pluggy_transaction_id text;
CREATE UNIQUE INDEX statement_entries_pluggy_transaction_key ON public.statement_entries (upload_id, pluggy_transaction_id);

COMMENT ON COLUMN public.statement_uploads.pluggy_item_id IS 'Set when the row is a bank account connected through Pluggy instead of a sent file';