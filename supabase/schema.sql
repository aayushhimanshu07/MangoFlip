-- ============================================================
-- MangoFlip Betting App — Supabase Schema + RLS (secure)
-- Paste this entire file into the Supabase SQL Editor and run.
-- ============================================================

-- ----------------------------------------------------------
-- TABLES
-- ----------------------------------------------------------

create table public.users_profile (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  balance integer not null default 1000,
  created_at timestamptz not null default now()
);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.users_profile(id) on delete cascade,
  receiver_id uuid not null references public.users_profile(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  unique (requester_id, receiver_id),
  check (requester_id <> receiver_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users_profile(id) on delete cascade,
  receiver_id uuid not null references public.users_profile(id) on delete cascade,
  content text not null check (char_length(trim(content)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references public.users_profile(id) on delete cascade,
  to_id uuid not null references public.users_profile(id) on delete cascade,
  amount integer not null check (amount > 0),
  type text not null check (type in ('bet_win', 'bet_loss', 'transfer', 'ad_reward')),
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------
-- INDEXES
-- ----------------------------------------------------------

create index idx_users_profile_username on public.users_profile (username);
create index idx_friendships_requester on public.friendships (requester_id);
create index idx_friendships_receiver on public.friendships (receiver_id);
create index idx_messages_sender on public.messages (sender_id);
create index idx_messages_receiver on public.messages (receiver_id);
create index idx_messages_created on public.messages (created_at);
create index idx_transactions_from on public.transactions (from_id);
create index idx_transactions_to on public.transactions (to_id);
create index idx_transactions_created on public.transactions (created_at desc);

-- ----------------------------------------------------------
-- SECURITY TRIGGERS
-- ----------------------------------------------------------

create or replace function public.enforce_no_direct_balance_update()
returns trigger
language plpgsql
as $$
begin
  if new.balance is distinct from old.balance then
    if current_setting('app.internal_balance_update', true) is distinct from 'true' then
      raise exception 'Direct balance updates are not allowed';
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_enforce_no_direct_balance_update
  before update on public.users_profile
  for each row
  execute function public.enforce_no_direct_balance_update();

create or replace function public.enforce_profile_insert_defaults()
returns trigger
language plpgsql
as $$
begin
  new.balance := 1000;
  return new;
end;
$$;

create trigger trg_profile_insert_defaults
  before insert on public.users_profile
  for each row
  execute function public.enforce_profile_insert_defaults();

-- ----------------------------------------------------------
-- ROW LEVEL SECURITY
-- ----------------------------------------------------------

alter table public.users_profile enable row level security;
alter table public.friendships enable row level security;
alter table public.messages enable row level security;
alter table public.transactions enable row level security;

-- users_profile policies
create policy "Users can insert own profile"
  on public.users_profile for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can read own profile"
  on public.users_profile for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can read friend profiles"
  on public.users_profile for select
  to authenticated
  using (
    exists (
      select 1 from public.friendships f
      where f.status in ('pending', 'accepted')
        and (
          (f.requester_id = auth.uid() and f.receiver_id = users_profile.id)
          or (f.receiver_id = auth.uid() and f.requester_id = users_profile.id)
        )
    )
  );

create policy "Users can update own profile"
  on public.users_profile for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- friendships policies
create policy "Users can read own friendships"
  on public.friendships for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = receiver_id);

create policy "Users can send friend requests"
  on public.friendships for insert
  to authenticated
  with check (
    auth.uid() = requester_id
    and requester_id <> receiver_id
  );

create policy "Receiver can update friendship status"
  on public.friendships for update
  to authenticated
  using (auth.uid() = receiver_id)
  with check (auth.uid() = receiver_id);

create policy "Users can delete own friendships"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = receiver_id);

-- messages policies
create policy "Users can read own messages"
  on public.messages for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = receiver_id);

create policy "Users can send messages to accepted friends"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and sender_id <> receiver_id
    and char_length(trim(content)) between 1 and 2000
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and (
          (f.requester_id = auth.uid() and f.receiver_id = messages.receiver_id)
          or (f.receiver_id = auth.uid() and f.requester_id = messages.receiver_id)
        )
    )
  );

-- transactions: read-only for clients; writes via RPC only
create policy "Users can read own transactions"
  on public.transactions for select
  to authenticated
  using (auth.uid() = from_id or auth.uid() = to_id);

-- ----------------------------------------------------------
-- RPC FUNCTIONS (SECURITY DEFINER)
-- ----------------------------------------------------------

create or replace function public.search_users(p_query text)
returns table(id uuid, username text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_clean text;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  v_clean := left(trim(coalesce(p_query, '')), 50);
  if v_clean = '' then
    return;
  end if;

  v_clean := replace(replace(replace(v_clean, '\', '\\'), '%', '\%'), '_', '\_');

  return query
  select u.id, u.username
  from public.users_profile u
  where u.id <> v_user_id
    and u.username ilike '%' || v_clean || '%' escape '\'
  order by u.username
  limit 10;
end;
$$;

grant execute on function public.search_users(text) to authenticated;

create or replace function public.flip_coin(p_amount integer, p_choice text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_balance integer;
  v_result text;
  v_won boolean;
  v_new_balance integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Invalid bet amount';
  end if;

  if p_choice is not null and p_choice not in ('heads', 'tails') then
    raise exception 'Invalid choice';
  end if;

  select balance into v_balance
  from public.users_profile
  where id = v_user_id
  for update;

  if v_balance is null then
    raise exception 'Profile not found';
  end if;

  if v_balance < p_amount then
    raise exception 'Insufficient balance';
  end if;

  perform set_config('app.internal_balance_update', 'true', true);

  v_new_balance := v_balance - p_amount;
  update public.users_profile set balance = v_new_balance where id = v_user_id;

  if p_choice is null then
    v_won := random() < 0.5;
    v_result := case when v_won then 'heads' else 'tails' end;
  else
    v_result := case when random() < 0.5 then 'heads' else 'tails' end;
    v_won := (p_choice = v_result);
  end if;

  if v_won then
    v_new_balance := v_new_balance + p_amount * 2;
    update public.users_profile set balance = v_new_balance where id = v_user_id;

    insert into public.transactions (from_id, to_id, amount, type)
    values (v_user_id, v_user_id, p_amount, 'bet_win');
  else
    insert into public.transactions (from_id, to_id, amount, type)
    values (v_user_id, v_user_id, p_amount, 'bet_loss');
  end if;

  return jsonb_build_object(
    'result', v_result,
    'won', v_won,
    'new_balance', v_new_balance
  );
end;
$$;

grant execute on function public.flip_coin(integer, text) to authenticated;

create or replace function public.claim_ad_reward()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_balance integer;
  v_new_balance integer;
begin
  if v_user_id is null then
    raise exception 'Not authenticated';
  end if;

  select balance into v_balance
  from public.users_profile
  where id = v_user_id
  for update;

  if v_balance is null then
    raise exception 'Profile not found';
  end if;

  perform set_config('app.internal_balance_update', 'true', true);

  v_new_balance := v_balance + 500;
  update public.users_profile set balance = v_new_balance where id = v_user_id;

  insert into public.transactions (from_id, to_id, amount, type)
  values (v_user_id, v_user_id, 500, 'ad_reward');

  return jsonb_build_object('new_balance', v_new_balance);
end;
$$;

grant execute on function public.claim_ad_reward() to authenticated;

create or replace function public.transfer_coins(p_to_id uuid, p_amount integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_from_id uuid := auth.uid();
  v_balance integer;
begin
  if v_from_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Amount must be positive';
  end if;

  if p_to_id = v_from_id then
    raise exception 'Cannot transfer to yourself';
  end if;

  if not exists (
    select 1 from public.friendships
    where status = 'accepted'
      and (
        (requester_id = v_from_id and receiver_id = p_to_id)
        or (requester_id = p_to_id and receiver_id = v_from_id)
      )
  ) then
    raise exception 'You can only transfer coins to accepted friends';
  end if;

  select balance into v_balance
  from public.users_profile
  where id = v_from_id
  for update;

  if v_balance is null then
    raise exception 'Profile not found';
  end if;

  if v_balance < p_amount then
    raise exception 'Insufficient balance';
  end if;

  perform set_config('app.internal_balance_update', 'true', true);

  update public.users_profile
  set balance = balance - p_amount
  where id = v_from_id;

  update public.users_profile
  set balance = balance + p_amount
  where id = p_to_id;

  insert into public.transactions (from_id, to_id, amount, type)
  values (v_from_id, p_to_id, p_amount, 'transfer');
end;
$$;

grant execute on function public.transfer_coins(uuid, integer) to authenticated;
