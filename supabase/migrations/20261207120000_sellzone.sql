-- Sellzone: map-pinned product ads, offers, and private arrangements.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade not null,
  title text not null,
  description text not null,
  price numeric(12,2),
  currency text not null default 'KES',
  lat double precision not null,
  lng double precision not null,
  visibility text not null default 'public' check (visibility in ('public', 'followers')),
  accepts_bids boolean not null default false,
  accepts_buy boolean not null default true,
  accepts_exchange boolean not null default false,
  contact_links jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'expired')),
  expires_at timestamptz not null,
  expiring_notice_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade not null,
  storage_path text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.product_bids (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade not null,
  bidder_id uuid references public.users(id) on delete cascade not null,
  amount numeric(12,2) not null check (amount > 0),
  message text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.product_offers (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade not null,
  sender_id uuid references public.users(id) on delete cascade not null,
  type text not null check (type in ('buy', 'exchange')),
  message text,
  amount numeric(12,2),
  offered_item text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now()
);

create table if not exists public.arrangements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete cascade not null,
  seller_id uuid references public.users(id) on delete cascade not null,
  counterparty_id uuid references public.users(id) on delete cascade not null,
  source text not null check (source in ('bid', 'buy', 'exchange')),
  source_id uuid not null,
  meetup_mode text not null default 'pinned' check (meetup_mode in ('pinned', 'other')),
  note text,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now()
);

create table if not exists public.arrangement_messages (
  id uuid primary key default gen_random_uuid(),
  arrangement_id uuid references public.arrangements(id) on delete cascade not null,
  sender_id uuid references public.users(id) on delete cascade not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade not null,
  product_id uuid references public.products(id) on delete cascade,
  kind text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, product_id, kind)
);

create table if not exists public.product_payments (
  reference text primary key,
  product_id uuid references public.products(id) on delete cascade not null,
  user_id uuid references public.users(id) on delete cascade not null,
  period text not null check (period in ('week', 'month', 'year')),
  amount integer not null,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.product_images enable row level security;
alter table public.product_bids enable row level security;
alter table public.product_offers enable row level security;
alter table public.arrangements enable row level security;
alter table public.arrangement_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.product_payments enable row level security;

create or replace function public.can_view_product(p public.products)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() = p.user_id
    or exists (select 1 from public.product_bids b where b.product_id = p.id and b.bidder_id = auth.uid())
    or exists (select 1 from public.product_offers o where o.product_id = p.id and o.sender_id = auth.uid())
    or exists (
      select 1 from public.arrangements a
      where a.product_id = p.id and (a.seller_id = auth.uid() or a.counterparty_id = auth.uid())
    )
    or (
      p.status = 'active'
      and p.expires_at > now()
      and (
        p.visibility = 'public'
        or (
          p.visibility = 'followers'
          and exists (
            select 1 from public.followers f
            where f.follower_id = auth.uid() and f.following_id = p.user_id
          )
        )
      )
    );
$$;

drop policy if exists "View allowed products" on public.products;
create policy "View allowed products" on public.products
  for select using (public.can_view_product(products));

drop policy if exists "Owners insert products" on public.products;
create policy "Owners insert products" on public.products
  for insert with check (auth.uid() = user_id);

drop policy if exists "Owners update products" on public.products;
create policy "Owners update products" on public.products
  for update using (auth.uid() = user_id);

drop policy if exists "View product images" on public.product_images;
create policy "View product images" on public.product_images
  for select using (
    exists (select 1 from public.products p where p.id = product_id and public.can_view_product(p))
  );

drop policy if exists "Owners insert product images" on public.product_images;
create policy "Owners insert product images" on public.product_images
  for insert with check (
    exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "Owners delete product images" on public.product_images;
create policy "Owners delete product images" on public.product_images
  for delete using (
    exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "View product bids" on public.product_bids;
create policy "View product bids" on public.product_bids
  for select using (
    bidder_id = auth.uid()
    or exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "Create product bids" on public.product_bids;
create policy "Create product bids" on public.product_bids
  for insert with check (bidder_id = auth.uid());

drop policy if exists "Update product bids" on public.product_bids;
create policy "Update product bids" on public.product_bids
  for update using (
    exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "View product offers" on public.product_offers;
create policy "View product offers" on public.product_offers
  for select using (
    sender_id = auth.uid()
    or exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "Create product offers" on public.product_offers;
create policy "Create product offers" on public.product_offers
  for insert with check (sender_id = auth.uid());

drop policy if exists "Update product offers" on public.product_offers;
create policy "Update product offers" on public.product_offers
  for update using (
    exists (select 1 from public.products p where p.id = product_id and p.user_id = auth.uid())
  );

drop policy if exists "View own arrangements" on public.arrangements;
create policy "View own arrangements" on public.arrangements
  for select using (seller_id = auth.uid() or counterparty_id = auth.uid());

drop policy if exists "Participants update arrangements" on public.arrangements;
create policy "Participants update arrangements" on public.arrangements
  for update using (seller_id = auth.uid() or counterparty_id = auth.uid());

drop policy if exists "Participants insert arrangements" on public.arrangements;
create policy "Participants insert arrangements" on public.arrangements
  for insert with check (seller_id = auth.uid());

drop policy if exists "View arrangement messages" on public.arrangement_messages;
create policy "View arrangement messages" on public.arrangement_messages
  for select using (
    exists (
      select 1 from public.arrangements a
      where a.id = arrangement_id and (a.seller_id = auth.uid() or a.counterparty_id = auth.uid())
    )
  );

drop policy if exists "Send arrangement messages" on public.arrangement_messages;
create policy "Send arrangement messages" on public.arrangement_messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.arrangements a
      where a.id = arrangement_id and (a.seller_id = auth.uid() or a.counterparty_id = auth.uid())
    )
  );

drop policy if exists "Read own notifications" on public.notifications;
create policy "Read own notifications" on public.notifications
  for select using (user_id = auth.uid());

drop policy if exists "Update own notifications" on public.notifications;
create policy "Update own notifications" on public.notifications
  for update using (user_id = auth.uid());

drop policy if exists "View own payments" on public.product_payments;
create policy "View own payments" on public.product_payments
  for select using (user_id = auth.uid());

drop policy if exists "Create own payments" on public.product_payments;
create policy "Create own payments" on public.product_payments
  for insert with check (user_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-images',
  'product-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists "Public read product images" on storage.objects;
create policy "Public read product images" on storage.objects
  for select using (bucket_id = 'product-images');

drop policy if exists "Users upload own product images" on storage.objects;
create policy "Users upload own product images" on storage.objects
  for insert with check (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users delete own product images" on storage.objects;
create policy "Users delete own product images" on storage.objects
  for delete using (
    bucket_id = 'product-images'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create or replace function public.process_sellzone_expiry()
returns table (user_email text, product_title text, product_expires_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  p record;
  recipient uuid;
  recipient_email text;
  inserted_id uuid;
begin
  for p in
    select * from public.products
    where status = 'active'
      and expires_at > now()
      and expires_at <= now() + interval '24 hours'
      and expiring_notice_sent_at is null
  loop
    for recipient in
      select p.user_id
      union
      select bidder_id from public.product_bids where product_id = p.id
      union
      select sender_id from public.product_offers where product_id = p.id
    loop
      insert into public.notifications (user_id, product_id, kind)
      values (recipient, p.id, 'product_expiring')
      on conflict (user_id, product_id, kind) do nothing
      returning id into inserted_id;

      if inserted_id is not null then
        select email into recipient_email from public.users where id = recipient;
        user_email := recipient_email;
        product_title := p.title;
        product_expires_at := p.expires_at;
        return next;
      end if;
      inserted_id := null;
    end loop;

    update public.products set expiring_notice_sent_at = now() where id = p.id;
  end loop;

  update public.products
  set status = 'expired', updated_at = now()
  where status = 'active' and expires_at <= now();
end;
$$;

create or replace function public.confirm_product_payment(p_reference text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  payment public.product_payments%rowtype;
  extension interval;
  base timestamptz;
begin
  select * into payment from public.product_payments where reference = p_reference;
  if not found then
    raise exception 'Unknown payment';
  end if;
  if payment.status = 'paid' then
    return payment.product_id;
  end if;

  extension := case payment.period
    when 'week' then interval '7 days'
    when 'month' then interval '30 days'
    when 'year' then interval '365 days'
  end;

  select greatest(now(), expires_at) into base from public.products where id = payment.product_id;

  update public.products
  set expires_at = base + extension,
      status = 'active',
      expiring_notice_sent_at = null,
      updated_at = now()
  where id = payment.product_id;

  update public.product_payments set status = 'paid' where reference = p_reference;
  return payment.product_id;
end;
$$;

revoke all on function public.confirm_product_payment(text) from public;
grant execute on function public.process_sellzone_expiry() to anon, authenticated, service_role;
grant execute on function public.confirm_product_payment(text) to service_role;
