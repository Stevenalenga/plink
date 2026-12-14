-- Direct messages: one conversation per pair of people.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_low uuid references public.users(id) on delete cascade not null,
  user_high uuid references public.users(id) on delete cascade not null,
  status text not null default 'accepted' check (status in ('pending', 'accepted', 'declined')),
  requested_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint conversations_ordered_pair check (user_low < user_high),
  constraint conversations_unique_pair unique (user_low, user_high)
);

create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  sender_id uuid references public.users(id) on delete cascade not null,
  body text not null check (char_length(btrim(body)) >= 1 and char_length(body) <= 1000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists idx_direct_messages_conversation_created
  on public.direct_messages (conversation_id, created_at);

create index if not exists idx_direct_messages_unread
  on public.direct_messages (conversation_id)
  where read_at is null;

create index if not exists idx_conversations_user_low on public.conversations (user_low);
create index if not exists idx_conversations_user_high on public.conversations (user_high);

create or replace function public.touch_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations
  set updated_at = now()
  where id = new.conversation_id;
  return new;
end;
$$;

drop trigger if exists direct_messages_touch_conversation on public.direct_messages;
create trigger direct_messages_touch_conversation
  after insert on public.direct_messages
  for each row
  execute function public.touch_conversation_on_message();

create or replace function public.protect_direct_message_edit()
returns trigger
language plpgsql
as $$
begin
  if new.body is distinct from old.body
    or new.sender_id is distinct from old.sender_id
    or new.conversation_id is distinct from old.conversation_id
    or new.created_at is distinct from old.created_at
  then
    raise exception 'Only read_at can change';
  end if;
  return new;
end;
$$;

drop trigger if exists direct_messages_protect_edit on public.direct_messages;
create trigger direct_messages_protect_edit
  before update on public.direct_messages
  for each row
  execute function public.protect_direct_message_edit();

alter table public.conversations enable row level security;
alter table public.direct_messages enable row level security;

drop policy if exists "Participants view conversations" on public.conversations;
create policy "Participants view conversations" on public.conversations
  for select using (auth.uid() = user_low or auth.uid() = user_high);

drop policy if exists "Participants create conversations" on public.conversations;
create policy "Participants create conversations" on public.conversations
  for insert with check (auth.uid() = user_low or auth.uid() = user_high);

drop policy if exists "Participants update conversations" on public.conversations;
create policy "Participants update conversations" on public.conversations
  for update using (auth.uid() = user_low or auth.uid() = user_high)
  with check (auth.uid() = user_low or auth.uid() = user_high);

drop policy if exists "Participants view direct messages" on public.direct_messages;
create policy "Participants view direct messages" on public.direct_messages
  for select using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_low = auth.uid() or c.user_high = auth.uid())
    )
  );

drop policy if exists "Participants send direct messages" on public.direct_messages;
create policy "Participants send direct messages" on public.direct_messages
  for insert with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_low = auth.uid() or c.user_high = auth.uid())
    )
  );

drop policy if exists "Recipients mark direct messages read" on public.direct_messages;
create policy "Recipients mark direct messages read" on public.direct_messages
  for update using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_low = auth.uid() or c.user_high = auth.uid())
    )
  )
  with check (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_low = auth.uid() or c.user_high = auth.uid())
    )
  );

alter table public.conversations
  add column if not exists status text not null default 'accepted';

alter table public.conversations
  add column if not exists requested_by uuid references public.users(id) on delete set null;

do $$
begin
  alter table public.conversations
    add constraint conversations_status_check
    check (status in ('pending', 'accepted', 'declined'));
exception
  when duplicate_object then null;
end $$;

alter table public.direct_messages
  add column if not exists delivered_at timestamptz,
  add column if not exists kind text not null default 'text',
  add column if not exists attachment jsonb;

alter table public.direct_messages drop constraint if exists direct_messages_body_check;
alter table public.direct_messages drop constraint if exists direct_messages_kind_check;

alter table public.direct_messages
  add constraint direct_messages_body_check
  check (char_length(body) <= 1000 and (kind <> 'text' or char_length(btrim(body)) >= 1));

alter table public.direct_messages
  add constraint direct_messages_kind_check
  check (kind in ('text', 'image', 'file', 'gif', 'contact'));

alter table public.users
  add column if not exists share_message_receipts boolean not null default true;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'message-files',
  'message-files',
  true,
  10485760,
  array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf', 'text/plain',
    'application/zip',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

drop policy if exists "Public read message files" on storage.objects;
create policy "Public read message files" on storage.objects
  for select using (bucket_id = 'message-files');

drop policy if exists "Users upload own message files" on storage.objects;
create policy "Users upload own message files" on storage.objects
  for insert with check (
    bucket_id = 'message-files'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

create or replace function public.protect_direct_message_edit()
returns trigger
language plpgsql
as $$
begin
  if new.body is distinct from old.body
    or new.sender_id is distinct from old.sender_id
    or new.conversation_id is distinct from old.conversation_id
    or new.created_at is distinct from old.created_at
    or new.kind is distinct from old.kind
    or new.attachment is distinct from old.attachment
  then
    raise exception 'Only delivery status can change';
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
