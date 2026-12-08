-- Owners can delete their own ads.
-- expires_at and status only change from the expiry job or a verified payment.

drop policy if exists "Owners delete products" on public.products;
create policy "Owners delete products" on public.products
  for delete using (auth.uid() = user_id);

create or replace function public.protect_product_schedule()
returns trigger
language plpgsql
as $$
begin
  if new.expires_at is distinct from old.expires_at
     or new.status is distinct from old.status
     or new.user_id is distinct from old.user_id
  then
    if coalesce(current_setting('sellzone.allow_schedule_change', true), '') is distinct from 'on' then
      raise exception 'The ad end date stays the same unless you pay to extend it';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_product_schedule on public.products;
create trigger protect_product_schedule
  before update on public.products
  for each row
  execute function public.protect_product_schedule();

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
  perform set_config('sellzone.allow_schedule_change', 'on', true);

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
  perform set_config('sellzone.allow_schedule_change', 'on', true);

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
