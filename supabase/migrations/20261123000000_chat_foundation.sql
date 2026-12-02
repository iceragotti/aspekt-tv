create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique,
  display_name text not null,
  role text not null default 'user'
    check (role in ('user', 'creator', 'moderator')),
  age_verified boolean not null default false,
  created_at timestamptz not null default now(),
  constraint profiles_handle_length check (char_length(handle) between 3 and 24),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 40)
);

create table if not exists public.blocked_users (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocked_users_not_self check (blocker_id <> blocked_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(trim(body)) between 1 and 1000),
  constraint messages_not_self check (sender_id <> receiver_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid references public.messages(id) on delete set null,
  reason text not null,
  created_at timestamptz not null default now(),
  constraint reports_reason_length check (char_length(trim(reason)) between 3 and 500),
  constraint reports_not_self check (reporter_id <> reported_user_id)
);

create index if not exists idx_messages_participants_time
  on public.messages (sender_id, receiver_id, created_at desc);

create index if not exists idx_messages_receiver_time
  on public.messages (receiver_id, created_at desc);


alter table public.profiles enable row level security;
alter table public.blocked_users enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;
revoke all on public.profiles, public.blocked_users, public.messages, public.reports from public, anon, authenticated;
