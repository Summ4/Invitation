-- Run this once in Supabase → SQL Editor → New query

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  attendance text not null,
  guest_count integer not null default 1,
  song text,
  created_at timestamptz not null default now()
);

alter table public.rsvps enable row level security;

-- Guests can submit; admin page reads/deletes with the same anon key (private link + password)
drop policy if exists "Allow public insert" on public.rsvps;
drop policy if exists "Allow public read" on public.rsvps;
drop policy if exists "Allow public delete" on public.rsvps;

create policy "Allow public insert"
  on public.rsvps for insert
  to anon, authenticated
  with check (true);

create policy "Allow public read"
  on public.rsvps for select
  to anon, authenticated
  using (true);

create policy "Allow public delete"
  on public.rsvps for delete
  to anon, authenticated
  using (true);
