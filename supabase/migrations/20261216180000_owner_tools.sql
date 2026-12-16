-- Views, contacts, schedule, and boost. Safe to run again.

alter table public.locations add column if not exists view_count integer not null default 0;
alter table public.products add column if not exists view_count integer not null default 0;
alter table public.locations add column if not exists starts_at timestamptz not null default now();
alter table public.products add column if not exists starts_at timestamptz not null default now();
alter table public.locations add column if not exists boosted_until timestamptz;
alter table public.products add column if not exists boosted_until timestamptz;

create table if not exists public.contact_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete cascade not null,
  target_type text not null,
  target_id uuid not null,
  created_at timestamptz not null default now(),
  unique (actor_id, target_type, target_id),
  constraint contact_events_target_type_check check (target_type in ('location', 'product'))
);

alter table public.contact_events enable row level security;

drop policy if exists "People record their own contacts" on public.contact_events;
create policy "People record their own contacts" on public.contact_events
  for insert with check (actor_id = auth.uid());

drop policy if exists "People read their own contacts" on public.contact_events;
create policy "People read their own contacts" on public.contact_events
  for select using (actor_id = auth.uid());

alter table public.product_payments add column if not exists location_id uuid references public.locations(id) on delete cascade;
alter table public.product_payments add column if not exists purpose text not null default 'extend';
alter table public.product_payments alter column product_id drop not null;

alter table public.product_payments drop constraint if exists product_payments_purpose_check;
alter table public.product_payments add constraint product_payments_purpose_check
  check (purpose in ('extend', 'boost'));

alter table public.product_payments drop constraint if exists product_payments_target_check;
alter table public.product_payments add constraint product_payments_target_check
  check (product_id is not null or location_id is not null);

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
  perform set_config('sellzone.allow_schedule_change', 'on', true);

  select * into payment from public.product_payments where reference = p_reference;
  if not found then
    raise exception 'Unknown payment';
  end if;
  if payment.status = 'paid' then
    return coalesce(payment.product_id, payment.location_id);
  end if;

  extension := case payment.period
    when 'week' then interval '7 days'
    when 'month' then interval '30 days'
    when 'year' then interval '365 days'
  end;

  if payment.purpose = 'boost' then
    if payment.product_id is not null then
      select greatest(now(), coalesce(boosted_until, now())) into base from public.products where id = payment.product_id;
      update public.products set boosted_until = base + extension, updated_at = now() where id = payment.product_id;
    else
      select greatest(now(), coalesce(boosted_until, now())) into base from public.locations where id = payment.location_id;
      update public.locations set boosted_until = base + extension where id = payment.location_id;
    end if;
  else
    select greatest(now(), expires_at) into base from public.products where id = payment.product_id;
    update public.products
    set expires_at = base + extension,
        status = 'active',
        expiring_notice_sent_at = null,
        updated_at = now()
    where id = payment.product_id;
  end if;

  update public.product_payments set status = 'paid' where reference = p_reference;
  return coalesce(payment.product_id, payment.location_id);
end;
$$;

revoke all on function public.confirm_product_payment(text) from public;
grant execute on function public.confirm_product_payment(text) to service_role;

notify pgrst, 'reload schema';
