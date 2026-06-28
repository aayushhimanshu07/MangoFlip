-- ============================================================
-- MangoFlip Security Fixes — run in Supabase SQL Editor
-- Apply AFTER the initial schema.sql
-- ============================================================

-- ----------------------------------------------------------
-- 1. Block direct balance updates (console manipulation)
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

drop trigger if exists trg_enforce_no_direct_balance_update on public.users_profile;

create trigger trg_enforce_no_direct_balance_update
  before update on public.users_profile
  for each row
  execute function public.enforce_no_direct_balance_update();

-- Force starting balance on signup (ignore client-supplied balance)
create or replace function public.enforce_profile_insert_defaults()
returns trigger
language plpgsql
as $$
begin
  new.balance := 1000;
  return new;
end;
$$;

drop trigger if exists trg_profile_insert_defaults on public.users_profile;

create trigger trg_profile_insert_defaults
  before insert on public.users_profile
  for each row
  execute function public.enforce_profile_insert_defaults();

-- ----------------------------------------------------------
-- 2. Restrict profile reads (hide other users' balances)
-- ----------------------------------------------------------

drop policy if exists "Authenticated users can read profiles" on public.users_profile;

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

-- Username search without exposing balance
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

  -- Escape ILIKE wildcards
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

-- ----------------------------------------------------------
-- 3. Revoke client-side transaction inserts (fake history)
-- ----------------------------------------------------------

drop policy if exists "Users can insert own transactions" on public.transactions;

-- ----------------------------------------------------------
-- 4. Tighten friendship insert (no self-requests)
-- ----------------------------------------------------------

drop policy if exists "Users can send friend requests" on public.friendships;

create policy "Users can send friend requests"
  on public.friendships for insert
  to authenticated
  with check (
    auth.uid() = requester_id
    and requester_id <> receiver_id
  );

-- ----------------------------------------------------------
-- 5. Messages only between accepted friends
-- ----------------------------------------------------------

drop policy if exists "Users can send messages" on public.messages;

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

-- ----------------------------------------------------------
-- 6. Server-side mango flip (prevent client rigging)
-- ----------------------------------------------------------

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

-- ----------------------------------------------------------
-- 7. Server-side ad reward (prevent unlimited free coins)
-- ----------------------------------------------------------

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

  v_new_balance := v_balance + 200;
  update public.users_profile set balance = v_new_balance where id = v_user_id;

  insert into public.transactions (from_id, to_id, amount, type)
  values (v_user_id, v_user_id, 200, 'ad_reward');

  return jsonb_build_object('new_balance', v_new_balance);
end;
$$;

grant execute on function public.claim_ad_reward() to authenticated;

-- ----------------------------------------------------------
-- 8. Harden transfer_coins with balance context flag
-- ----------------------------------------------------------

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
