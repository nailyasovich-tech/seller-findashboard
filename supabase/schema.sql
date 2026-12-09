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

-- Переписка бота в мессенджерах (Telegram, MAX).
-- Нужна для трёх вещей: контекст диалога, защита от повторной обработки
-- одного и того же сообщения и суточный лимит ответов на чат.
create table if not exists public.bot_messages (
  id bigserial primary key,
  channel text not null,
  chat_id text not null,
  -- Идентификатор сообщения из мессенджера. Есть только у сообщений
  -- пользователя: по нему отсекаются повторные доставки вебхука.
  message_id text,
  role text not null check (role in ('user', 'assistant')),
  text text not null,
  created_at timestamptz not null default now()
);

create index if not exists bot_messages_chat_idx
  on public.bot_messages (channel, chat_id, created_at desc);

-- Один и тот же message_id не должен попасть в таблицу дважды.
create unique index if not exists bot_messages_message_idx
  on public.bot_messages (channel, message_id)
  where message_id is not null;

-- Политик нет намеренно: с этой таблицей работает только сервер, по
-- service role key, который RLS не касается. Для всех остальных, включая
-- anon-ключ в браузере, таблица закрыта.
alter table public.bot_messages enable row level security;
