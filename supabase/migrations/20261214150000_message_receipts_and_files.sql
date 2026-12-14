-- Delivered and read receipts, message attachments, and the receipts setting.
-- Safe to run again. Also included at the end of 20261214120000_direct_messages.sql.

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
