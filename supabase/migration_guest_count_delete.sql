-- Run once in Supabase → SQL Editor (for existing projects)

alter table public.rsvps
  add column if not exists guest_count integer not null default 1;

drop policy if exists "Allow public delete" on public.rsvps;

create policy "Allow public delete"
  on public.rsvps for delete
  to anon, authenticated
  using (true);
