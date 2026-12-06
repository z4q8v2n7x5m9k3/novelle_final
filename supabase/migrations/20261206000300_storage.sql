-- Al Novelle: media storage bucket (P1). Requirements: M-01, M-02, M-04.
-- Public read (images are served on the public site). WebP only, because the server
-- pipeline (P3) converts every upload with sharp before storing it.
-- No INSERT/UPDATE/DELETE policies exist on storage.objects for anon or authenticated:
-- the only writer is the server route using the service-role key (bypasses RLS).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 8388608, array['image/webp'])
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Remove any client write policies that might have been added to this bucket by hand.
do $$
declare
  r record;
begin
  for r in
    select policyname from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and policyname like 'media_%'
  loop
    execute format('drop policy if exists %I on storage.objects', r.policyname);
  end loop;
end$$;
