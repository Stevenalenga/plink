-- Private bookmark collections. A person saves places they can see into lists
-- such as Favorites or Want to go, then shows one list on the map.
-- Safe to run again.

create table if not exists public.bookmark_collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade not null,
  name text not null,
  created_at timestamptz not null default now(),
  constraint bookmark_collections_name_check check (char_length(btrim(name)) between 1 and 40)
);

create unique index if not exists bookmark_collections_user_name
  on public.bookmark_collections (user_id, lower(name));

create table if not exists public.bookmark_places (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid references public.bookmark_collections(id) on delete cascade not null,
  location_id uuid references public.locations(id) on delete cascade not null,
  user_id uuid references public.users(id) on delete cascade not null,
  created_at timestamptz not null default now(),
  unique (collection_id, location_id)
);

create index if not exists idx_bookmark_places_user
  on public.bookmark_places (user_id);

alter table public.bookmark_collections enable row level security;
alter table public.bookmark_places enable row level security;

drop policy if exists "Owners manage bookmark collections" on public.bookmark_collections;
create policy "Owners manage bookmark collections" on public.bookmark_collections
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Owners manage bookmark places" on public.bookmark_places;
create policy "Owners manage bookmark places" on public.bookmark_places
  for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

notify pgrst, 'reload schema';
