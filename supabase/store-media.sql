-- Bucket público para fotos do cardápio (evita Base64 no JSON do store-state).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'store-media',
  'store-media',
  true,
  4194304,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "store_media_public_read" on storage.objects;
create policy "store_media_public_read"
  on storage.objects for select
  using (bucket_id = 'store-media');

drop policy if exists "store_media_server_write" on storage.objects;
create policy "store_media_server_write"
  on storage.objects for all
  using (bucket_id = 'store-media')
  with check (bucket_id = 'store-media');
