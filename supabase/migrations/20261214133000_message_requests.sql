-- Message requests: people who do not follow each other must accept.
-- Bidders and sellers are handled in the API and stay accepted.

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

drop policy if exists "Participants update conversations" on public.conversations;
create policy "Participants update conversations" on public.conversations
  for update using (auth.uid() = user_low or auth.uid() = user_high)
  with check (auth.uid() = user_low or auth.uid() = user_high);

notify pgrst, 'reload schema';
