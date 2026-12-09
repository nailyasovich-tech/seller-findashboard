-- Выполните этот скрипт в Supabase: SQL Editor → New query → вставить → Run.

create table if not exists public.workspace_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Каждый пользователь видит и меняет только свои данные.
alter table public.workspace_data enable row level security;

drop policy if exists "own data select" on public.workspace_data;
drop policy if exists "own data insert" on public.workspace_data;
drop policy if exists "own data update" on public.workspace_data;

create policy "own data select" on public.workspace_data
  for select using (auth.uid() = user_id);
create policy "own data insert" on public.workspace_data
  for insert with check (auth.uid() = user_id);
create policy "own data update" on public.workspace_data
  for update using (auth.uid() = user_id);
