-- Categories for places and ads. Safe to run again.

alter table public.locations add column if not exists category text not null default 'other';
alter table public.products add column if not exists category text not null default 'other';

alter table public.locations drop constraint if exists locations_category_check;
alter table public.locations add constraint locations_category_check
  check (category in ('food', 'shop', 'service', 'event', 'other'));

alter table public.products drop constraint if exists products_category_check;
alter table public.products add constraint products_category_check
  check (category in ('food', 'shop', 'service', 'event', 'other'));

notify pgrst, 'reload schema';
