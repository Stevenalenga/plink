-- Errors shown to people, and unexpected server failures. Safe to run again.

create table if not exists public.app_errors (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source text not null,
  message text not null,
  detail text,
  path text,
  status integer,
  user_id uuid,
  context jsonb not null default '{}'::jsonb,
  constraint app_errors_source_check check (source in ('client', 'server'))
);

create index if not exists app_errors_created_at_idx on public.app_errors (created_at desc);

alter table public.app_errors enable row level security;

notify pgrst, 'reload schema';
