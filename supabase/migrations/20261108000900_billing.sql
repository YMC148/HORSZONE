-- Monthly subscription billed through Stripe.
-- Stripe is the source of truth: the webhook (service role) mirrors subscriptions and invoices here.
-- Access rule: free launch mode OR active/trialing subscription OR past_due within the grace period.

alter table public.subscriptions drop constraint subscriptions_status_check;
alter table public.subscriptions add constraint subscriptions_status_check
  check (status in ('active', 'trialing', 'past_due', 'canceled', 'incomplete', 'incomplete_expired', 'unpaid', 'paused'));
alter table public.subscriptions
  add column cancel_at_period_end boolean not null default false,
  add column trial_end timestamptz,
  add column price_cents integer,
  add column created_at timestamptz not null default now();

-- Invoices mirrored from Stripe so the owner sees them in the app (PDF links are Stripe-hosted).
create table public.subscription_invoices (
  id text primary key,
  company_id uuid not null references public.companies (id) on delete cascade,
  number text,
  status text not null,
  amount_cents integer not null,
  currency text not null default 'eur',
  period_start timestamptz,
  period_end timestamptz,
  hosted_url text,
  pdf_url text,
  created_at timestamptz not null default now()
);
create index subscription_invoices_company_idx on public.subscription_invoices (company_id, created_at desc);
alter table public.subscription_invoices enable row level security;
revoke all on public.subscription_invoices from anon, authenticated;
grant select on public.subscription_invoices to authenticated;
create policy subscription_invoices_select on public.subscription_invoices for select to authenticated
  using ((company_id = public.my_company_id() and public.is_company_owner(company_id)) or public.is_admin());

-- Billing settings, editable by the admin without redeploying.
insert into public.app_settings (key, value) values
  ('subscription_trial_days', '14'::jsonb),
  ('subscription_grace_days', '7'::jsonb)
on conflict (key) do nothing;

create or replace function public.company_has_access(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((public.setting('launch_free_mode'))::boolean, false)
    or exists (
      select 1 from public.subscriptions s
      where s.company_id = target
        and (
          (s.status in ('active', 'trialing') and (s.current_period_end is null or s.current_period_end > now()))
          or (s.status = 'past_due' and s.current_period_end is not null
              and s.current_period_end + make_interval(days => coalesce((public.setting('subscription_grace_days'))::int, 0)) > now())
        )
    );
$$;

-- Notify the company (and the admin) when the subscription state changes.
create or replace function public.trg_subscription_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_old text := case when tg_op = 'UPDATE' then old.status else null end;
begin
  if v_old is not distinct from new.status then
    if tg_op = 'UPDATE' and new.cancel_at_period_end and not old.cancel_at_period_end then
      perform public.notify_company(new.company_id, 'billing.cancel_scheduled', 'Résiliation enregistrée',
        'Ton abonnement s''arrêtera le ' || to_char(new.current_period_end at time zone 'Europe/Paris', 'DD/MM/YYYY') || '.', '/compte/abonnement');
    end if;
    return new;
  end if;

  select name into v_name from public.companies where id = new.company_id;
  if new.status in ('active', 'trialing') and coalesce(v_old, '') not in ('active', 'trialing') then
    perform public.notify_company(new.company_id, 'billing.active', 'Abonnement actif',
      'Merci ! Tu peux prendre des RDV et des chantiers.', '/compte/abonnement');
    perform public.notify_admins('billing.new', 'Nouvel abonné', coalesce(v_name, 'Une entreprise') || ' est abonnée.', '/admin/abonnements');
  elsif new.status = 'past_due' then
    perform public.notify_company(new.company_id, 'billing.past_due', 'Paiement refusé',
      'Le prélèvement de ton abonnement a échoué. Mets à jour ta carte pour garder l''accès.', '/compte/abonnement');
  elsif new.status in ('canceled', 'unpaid', 'incomplete_expired') then
    perform public.notify_company(new.company_id, 'billing.ended', 'Abonnement terminé',
      'Ton abonnement est arrêté. Tu peux te réabonner à tout moment.', '/compte/abonnement');
    perform public.notify_admins('billing.ended', 'Abonnement arrêté', coalesce(v_name, 'Une entreprise') || ' n''est plus abonnée.', '/admin/abonnements');
  end if;
  return new;
end;
$$;
create trigger subscriptions_notify after insert or update on public.subscriptions
  for each row execute function public.trg_subscription_notify();

-- Admin overview: counts and monthly recurring revenue (in cents).
create or replace function public.admin_billing_overview()
returns table (active integer, trialing integer, past_due integer, canceling integer, mrr_cents bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  return query
  select
    count(*) filter (where s.status = 'active')::int,
    count(*) filter (where s.status = 'trialing')::int,
    count(*) filter (where s.status = 'past_due')::int,
    count(*) filter (where s.status in ('active', 'trialing') and s.cancel_at_period_end)::int,
    coalesce(sum(s.price_cents) filter (where s.status in ('active', 'past_due')), 0)::bigint
  from public.subscriptions s;
end;
$$;
revoke execute on function public.admin_billing_overview() from public, anon;
grant execute on function public.admin_billing_overview() to authenticated;
