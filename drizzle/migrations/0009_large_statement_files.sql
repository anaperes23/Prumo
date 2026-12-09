ALTER TABLE public.statement_uploads ADD COLUMN storage_path text;
ALTER TABLE public.statement_uploads ADD CONSTRAINT statement_storage_owner CHECK (storage_path IS NULL OR split_part(storage_path, '/', 1) = user_id::text);
CREATE POLICY "Owners read statement files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'statements' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners upload statement files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'statements' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "Owners remove statement files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'statements' AND (storage.foldername(name))[1] = (select auth.uid())::text);