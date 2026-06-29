-- Update claim_ad_reward reward from 200 to 500 coins
-- Run this in the Supabase SQL Editor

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
