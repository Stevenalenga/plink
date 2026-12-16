-- Block, mute, and reports. Safe to run again.

create table if not exists public.user_blocks (
  blocker_id uuid references public.users(id) on delete cascade not null,
  blocked_id uuid references public.users(id) on delete cascade not null,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create table if not exists public.user_mutes (
  muter_id uuid references public.users(id) on delete cascade not null,
  muted_id uuid references public.users(id) on delete cascade not null,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  constraint user_mutes_not_self check (muter_id <> muted_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.users(id) on delete cascade not null,
  target_type text not null,
  target_id uuid not null,
  reason text not null,
  status text not null default 'open',
  created_at timestamptz not null default now(),
  constraint reports_target_type_check check (target_type in ('user', 'location', 'product', 'message', 'comment', 'review')),
  constraint reports_status_check check (status in ('open', 'dismissed', 'actioned')),
  constraint reports_reason_check check (char_length(btrim(reason)) between 1 and 500)
);

create index if not exists idx_user_blocks_blocked on public.user_blocks (blocked_id);
create index if not exists idx_user_mutes_muted on public.user_mutes (muted_id);
create index if not exists idx_reports_status_created on public.reports (status, created_at desc);

alter table public.user_blocks enable row level security;
alter table public.user_mutes enable row level security;
alter table public.reports enable row level security;

drop policy if exists "People manage their blocks" on public.user_blocks;
create policy "People manage their blocks" on public.user_blocks
  for all
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());

drop policy if exists "People see blocks against them" on public.user_blocks;
create policy "People see blocks against them" on public.user_blocks
  for select
  using (blocked_id = auth.uid());

drop policy if exists "People manage their mutes" on public.user_mutes;
create policy "People manage their mutes" on public.user_mutes
  for all
  using (muter_id = auth.uid())
  with check (muter_id = auth.uid());

drop policy if exists "People file their own reports" on public.reports;
create policy "People file their own reports" on public.reports
  for insert
  with check (reporter_id = auth.uid());

drop policy if exists "People read their own reports" on public.reports;
create policy "People read their own reports" on public.reports
  for select
  using (reporter_id = auth.uid());

notify pgrst, 'reload schema';
