-- Phase 4 (V1: free launch) — subscription extension point.
-- Taking a RDV / job requires: verified company + valid documents + (free launch mode OR active subscription).
-- Stripe is not wired yet: the subscriptions table will be written only by the Stripe webhook (service role).

create table public.subscriptions (
  company_id uuid primary key references public.companies (id) on delete cascade,
  status text not null check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete')),
  current_period_end timestamptz,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  updated_at timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
create policy subscriptions_select on public.subscriptions for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin());

-- Idempotency log for future Stripe webhooks (each event id processed once).
create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;
revoke all on public.stripe_events from anon, authenticated;

create or replace function public.company_has_access(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((public.setting('launch_free_mode'))::boolean, false)
    or exists (
      select 1 from public.subscriptions s
      where s.company_id = target and s.status in ('active', 'trialing')
        and (s.current_period_end is null or s.current_period_end > now())
    );
$$;

create or replace function public.company_can_claim(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.companies c
    where c.id = target
      and c.status = 'verified'
      and cardinality(public.missing_documents(c.id)) = 0
      and public.company_has_access(c.id)
  );
$$;

revoke execute on function public.company_has_access(uuid) from public, anon;
grant execute on function public.company_has_access(uuid) to authenticated;
