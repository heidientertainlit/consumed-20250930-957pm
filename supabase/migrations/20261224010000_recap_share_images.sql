-- Images of recaps their owner chose to share by link. Anyone holding the exact
-- link can view one; there is no listing or read policy. Each member may add
-- only to their own folder, and nothing can be overwritten.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recap-shares', 'recap-shares', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "Members add their own recap images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'recap-shares'
  and (storage.foldername(name))[1] = auth.uid()::text
);
