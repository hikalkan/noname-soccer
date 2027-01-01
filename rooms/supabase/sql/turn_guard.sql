-- TURN credential guard for supabase/functions/turn.
-- Run once in the Supabase SQL Editor. turn_allow() counts the requests: at most per_ip_hour per
-- IP in an hour and per_day for everyone in a day; past either the function answers 429 and the
-- game plays on STUN only. Rows older than a day are dropped on the way.

create table if not exists public.turn_requests (
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists turn_requests_at on public.turn_requests (at);
create index if not exists turn_requests_ip_at on public.turn_requests (ip, at);
-- RLS on and no policies: the public (anon) key cannot read or write it.
alter table public.turn_requests enable row level security;

create or replace function public.turn_allow(p_ip text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  per_ip_hour constant int := 20;
  per_day constant int := 1000;
begin
  delete from turn_requests where at < now() - interval '1 day';
  if (select count(*) from turn_requests where ip = p_ip and at > now() - interval '1 hour') >= per_ip_hour then
    return false;
  end if;
  if (select count(*) from turn_requests) >= per_day then
    return false;
  end if;
  insert into turn_requests (ip) values (p_ip);
  return true;
end;
$$;

-- Only the function (service role) may ask.
revoke all on function public.turn_allow(text) from public, anon, authenticated;
grant execute on function public.turn_allow(text) to service_role;
