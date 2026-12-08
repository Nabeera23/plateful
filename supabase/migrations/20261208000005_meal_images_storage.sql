-- =====================================================================
-- Plateful: storage for meal and chef photos (Supabase only)
-- Files live at meal-images/<chef user id>/<file name>.
-- Anyone can view them (they are shown on public menus); only the chef
-- can add, replace or delete files in their own folder.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('meal-images', 'meal-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "meal-images: chefs read own folder"
  on storage.objects for select to authenticated
  using (bucket_id = 'meal-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "meal-images: chefs upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'meal-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.current_user_role()) = 'chef'
  );

create policy "meal-images: chefs update own files"
  on storage.objects for update to authenticated
  using (bucket_id = 'meal-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "meal-images: chefs delete own files"
  on storage.objects for delete to authenticated
  using (bucket_id = 'meal-images' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Live updates for the new customer and chef screens.
alter publication supabase_realtime add table public.subscriptions;
