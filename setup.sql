-- Einmal in Supabase unter "SQL Editor" einfügen und auf "Run" klicken.

create table if not exists public.nahrung_data (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) <= 40),
  value jsonb not null check (octet_length(value::text) < 500000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Jeder sieht und ändert nur die eigenen Daten.
alter table public.nahrung_data enable row level security;
drop policy if exists "nur eigene Daten" on public.nahrung_data;
create policy "nur eigene Daten" on public.nahrung_data
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.nahrung_data from anon;
grant select, insert, update, delete on public.nahrung_data to authenticated;

-- Damit man sein Konto samt Daten in der App löschen kann.
create or replace function public.konto_loeschen() returns void
  language sql security definer set search_path = ''
  as $$ delete from auth.users where id = (select auth.uid()) $$;
revoke execute on function public.konto_loeschen() from public, anon;
grant execute on function public.konto_loeschen() to authenticated;
