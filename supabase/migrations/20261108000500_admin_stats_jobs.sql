-- Admin dashboard: add jobs published / claimed per day.
drop function if exists public.admin_daily_stats(integer);
create function public.admin_daily_stats(p_days integer default 30)
returns table (day date, published integer, claimed integer, jobs_published integer, jobs_claimed integer, is_business_day boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  return query
  with days as (
    select generate_series(
      (now() at time zone 'Europe/Paris')::date - (least(greatest(p_days, 1), 365) - 1),
      (now() at time zone 'Europe/Paris')::date,
      interval '1 day'
    )::date as d
  )
  select
    days.d,
    (select count(*)::int from public.appointments a where (a.created_at at time zone 'Europe/Paris')::date = days.d),
    (select count(*)::int from public.appointment_claims c where (c.claimed_at at time zone 'Europe/Paris')::date = days.d),
    (select count(*)::int from public.jobs j where (j.created_at at time zone 'Europe/Paris')::date = days.d),
    (select count(*)::int from public.job_claims c where (c.claimed_at at time zone 'Europe/Paris')::date = days.d),
    extract(isodow from days.d) < 6
  from days
  order by days.d;
end;
$$;
revoke execute on function public.admin_daily_stats(integer) from public, anon;
grant execute on function public.admin_daily_stats(integer) to authenticated;
