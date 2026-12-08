-- =====================================================================
-- Plateful: avatar storage bucket and realtime
-- (Uses Supabase's built in "storage" schema and "supabase_realtime"
-- publication, so it only runs on a real Supabase project.)
-- =====================================================================

-- Public bucket for profile pictures. Max 2 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Each user may only write inside a folder named after their user id:
--   avatars/<user id>/<file name>
create policy "avatars: users read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: users upload to own folder"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: users update own files"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars: users delete own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Realtime: push delivery and order changes to the app.
-- RLS still applies, so a rider only receives their own deliveries.
alter publication supabase_realtime add table public.deliveries, public.orders;
