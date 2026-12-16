-- Comments on places and ads, star reviews on places, and social notices.
-- Safe to run again.

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.users(id) on delete cascade not null,
  target_type text not null,
  target_id uuid not null,
  body text not null,
  created_at timestamptz not null default now(),
  constraint comments_target_type_check check (target_type in ('location', 'product')),
  constraint comments_body_check check (char_length(btrim(body)) between 1 and 500)
);

create table if not exists public.place_reviews (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid references public.users(id) on delete cascade not null,
  location_id uuid references public.locations(id) on delete cascade not null,
  rating integer not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  unique (reviewer_id, location_id),
  constraint place_reviews_rating_check check (rating between 1 and 5),
  constraint place_reviews_body_check check (char_length(body) <= 500)
);

create index if not exists idx_comments_target on public.comments (target_type, target_id, created_at desc);
create index if not exists idx_place_reviews_location on public.place_reviews (location_id);

alter table public.notifications add column if not exists actor_id uuid references public.users(id) on delete set null;
alter table public.notifications add column if not exists source_id uuid;
alter table public.notifications add column if not exists location_id uuid references public.locations(id) on delete set null;

create unique index if not exists notifications_social_once
  on public.notifications (user_id, kind, source_id)
  where source_id is not null;

do $$
begin
  if to_regclass('public.reports') is not null then
    alter table public.reports drop constraint if exists reports_target_type_check;
    alter table public.reports add constraint reports_target_type_check
      check (target_type in ('user', 'location', 'product', 'message', 'comment', 'review'));
  end if;
end $$;

alter table public.comments enable row level security;
alter table public.place_reviews enable row level security;

drop policy if exists "People read comments" on public.comments;
create policy "People read comments" on public.comments
  for select using (true);

drop policy if exists "People write their comments" on public.comments;
create policy "People write their comments" on public.comments
  for insert with check (author_id = auth.uid());

drop policy if exists "People delete their comments" on public.comments;
create policy "People delete their comments" on public.comments
  for delete using (
    author_id = auth.uid()
    or (target_type = 'location' and exists (
      select 1 from public.locations where id = target_id and user_id = auth.uid()
    ))
    or (target_type = 'product' and exists (
      select 1 from public.products where id = target_id and user_id = auth.uid()
    ))
  );

drop policy if exists "People read reviews" on public.place_reviews;
create policy "People read reviews" on public.place_reviews
  for select using (true);

drop policy if exists "People write their reviews" on public.place_reviews;
create policy "People write their reviews" on public.place_reviews
  for insert with check (reviewer_id = auth.uid());

drop policy if exists "People update their reviews" on public.place_reviews;
create policy "People update their reviews" on public.place_reviews
  for update using (reviewer_id = auth.uid());

drop policy if exists "Create social notices" on public.notifications;
create policy "Create social notices" on public.notifications
  for insert with check (actor_id = auth.uid() and user_id <> auth.uid());

notify pgrst, 'reload schema';
