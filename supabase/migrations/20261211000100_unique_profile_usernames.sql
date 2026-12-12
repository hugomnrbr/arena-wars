-- Arena Wars: impedir nicks duplicados sem diferenciar maiusculas/minusculas.
-- Execute este arquivo no SQL Editor do projeto Supabase.

do $$
begin
  if exists (
    select 1
    from public.profiles
    where username is not null and btrim(username) <> ''
    group by lower(btrim(username))
    having count(*) > 1
  ) then
    raise exception 'Existem nicks duplicados em public.profiles. Corrija os duplicados antes de aplicar a restricao.';
  end if;
end
$$;

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(btrim(username)))
  where username is not null and btrim(username) <> '';

create or replace function public.is_arena_username_taken(p_username text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where lower(btrim(username)) = lower(btrim(p_username))
  );
$$;

revoke all on function public.is_arena_username_taken(text) from public;
grant execute on function public.is_arena_username_taken(text) to anon, authenticated;
