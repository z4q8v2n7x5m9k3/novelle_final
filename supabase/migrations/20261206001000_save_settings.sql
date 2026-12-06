-- P5: save several site settings in one transaction with a stale-edit check (S-01, S-03, S-09,
-- D-04; DECISIONS #82).
--
-- items: [{ "key": "contact.phone", "value": <jsonb>, "expected_updated_at": "<timestamptz>" }, ...]
--
-- SECURITY INVOKER: RLS still decides who may write which key (content editors: seo.* only;
-- admins: everything). Because an RLS-filtered UPDATE silently matches no row, the function checks
-- the role itself first, so a forbidden key is reported as 42501 instead of looking like a stale
-- edit. Every key must already exist (they are seeded by `npm run db:seed`); a missing key is
-- P0002. A row whose updated_at no longer matches what the editor loaded raises P0001 with the
-- message 'STALE:<key>', and the whole save rolls back, so either every key changes or none does.
-- Returns the saved rows (new updated_at values) for the editor's next save.

create or replace function public.save_settings(items jsonb)
returns setof public.site_settings
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item jsonb;
  k text;
  role text := private.current_user_role();
  saved public.site_settings;
begin
  if role is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 then
    raise exception 'items must be a non-empty array' using errcode = '22023';
  end if;

  for item in select * from jsonb_array_elements(items) loop
    k := item ->> 'key';
    if k is null or item -> 'value' is null or item ->> 'expected_updated_at' is null then
      raise exception 'each item needs key, value and expected_updated_at' using errcode = '22023';
    end if;
    if role <> 'admin' and k not like 'seo.%' then
      raise exception 'FORBIDDEN:%', k using errcode = '42501';
    end if;
    if not exists (select 1 from public.site_settings s where s.key = k) then
      raise exception 'MISSING:%', k using errcode = 'P0002';
    end if;

    update public.site_settings s
       set value = item -> 'value'
     where s.key = k
       and s.updated_at = (item ->> 'expected_updated_at')::timestamptz
    returning s.* into saved;

    if saved is null then
      raise exception 'STALE:%', k using errcode = 'P0001';
    end if;
    return next saved;
    saved := null;
  end loop;
end;
$$;

revoke all on function public.save_settings(jsonb) from public, anon;
grant execute on function public.save_settings(jsonb) to authenticated;
