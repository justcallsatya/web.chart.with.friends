-- Run this entire file in Supabase Dashboard > SQL Editor.
-- Enable Anonymous Sign-Ins first: Authentication > Providers > Anonymous.
create extension if not exists pgcrypto;

create table if not exists public.private_rooms (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.room_members (
  room_id uuid not null references public.private_rooms(id) on delete cascade,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.private_rooms(id) on delete cascade,
  user_id uuid not null,
  nickname text not null check (char_length(nickname) between 1 and 24),
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create index if not exists messages_room_created_idx on public.messages(room_id, created_at);

alter table public.private_rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;

-- Membership can only be read by the signed-in member.
drop policy if exists "members read own memberships" on public.room_members;
create policy "members read own memberships" on public.room_members
for select to authenticated using (user_id = auth.uid());

-- Only members can read messages in their room.
drop policy if exists "members read room messages" on public.messages;
create policy "members read room messages" on public.messages
for select to authenticated using (
  exists (select 1 from public.room_members rm
          where rm.room_id = messages.room_id and rm.user_id = auth.uid())
);

-- Only a room member can send as themselves.
drop policy if exists "members send room messages" on public.messages;
create policy "members send room messages" on public.messages
for insert to authenticated with check (
  user_id = auth.uid()
  and exists (select 1 from public.room_members rm
              where rm.room_id = messages.room_id and rm.user_id = auth.uid())
);

-- Room creation and joining happen through these checked RPC functions.
create or replace function public.create_private_room(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare new_room_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_code is null or char_length(p_code) < 10 or char_length(p_code) > 80 then
    raise exception 'Room code must be 10 to 80 characters';
  end if;
  insert into private_rooms(code_hash) values (crypt(p_code, gen_salt('bf')))
  returning id into new_room_id;
  insert into room_members(room_id, user_id) values (new_room_id, auth.uid());
  return new_room_id;
exception when unique_violation then
  raise exception 'That room code is already in use. Choose a different code.';
end;
$$;

create or replace function public.join_private_room(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare found_room_id uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_code is null or char_length(p_code) < 10 or char_length(p_code) > 80 then
    raise exception 'Invalid room code';
  end if;
  select id into found_room_id from private_rooms
  where code_hash = crypt(p_code, code_hash)
  limit 1;
  if found_room_id is null then raise exception 'Room not found. Check the room code.'; end if;
  insert into room_members(room_id, user_id) values (found_room_id, auth.uid())
  on conflict do nothing;
  return found_room_id;
end;
$$;

revoke all on function public.create_private_room(text) from public;
revoke all on function public.join_private_room(text) from public;
grant execute on function public.create_private_room(text) to authenticated;
grant execute on function public.join_private_room(text) to authenticated;

grant select on public.room_members to authenticated;
grant select, insert on public.messages to authenticated;

-- Enable Realtime events for the messages table.
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception when duplicate_object then null;
end $$;
