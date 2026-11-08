-- Phase 5 — Trust & retention: in-app notifications (+ web push outbox), document expiry alerts,
-- reliability score.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null default '',
  url text not null default '/rdv',
  read_at timestamptz,
  push_status text not null default 'pending' check (push_status in ('pending', 'sent', 'skipped')),
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_push_pending_idx on public.notifications (id) where push_status = 'pending';

create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.profiles add column notify_new_listings boolean not null default true;
grant update (notify_new_listings) on public.profiles to authenticated;

alter table public.documents add column expiry_alert_sent_at timestamptz;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.notify_company(p_company uuid, p_kind text, p_title text, p_body text, p_url text, p_except_user uuid default null)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select m.user_id, p_kind, p_title, p_body, p_url
  from public.company_members m
  where m.company_id = p_company and m.user_id is distinct from p_except_user;
$$;

create or replace function public.notify_admins(p_kind text, p_title text, p_body text, p_url text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select p.id, p_kind, p_title, p_body, p_url from public.profiles p where p.is_admin;
$$;

-- New listing: members of companies covering the department, allowed to take it, not blocked, opted in.
create or replace function public.notify_new_listing(
  p_department text, p_publisher uuid, p_types public.company_type[], p_only_company uuid,
  p_kind text, p_title text, p_body text, p_url text
)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select distinct m.user_id, p_kind, p_title, p_body, p_url
  from public.companies c
  join public.company_members m on m.company_id = c.id
  join public.profiles p on p.id = m.user_id
  where c.id <> p_publisher
    and c.type = any (p_types)
    and c.status not in ('rejected', 'suspended', 'struck_off')
    and p.notify_new_listings
    and (
      (p_only_company is not null and c.id = p_only_company)
      or (p_only_company is null and exists (
        select 1 from public.company_departments d where d.company_id = c.id and d.department = p_department))
    );
$$;

revoke execute on function public.notify_company(uuid, text, text, text, text, uuid), public.notify_admins(text, text, text, text),
  public.notify_new_listing(text, uuid, public.company_type[], uuid, text, text, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create or replace function public.trg_appointment_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
begin
  if tg_op = 'INSERT' then
    perform public.notify_new_listing(new.department, new.company_id, array['regie', 'commercial', 'installateur']::public.company_type[], null,
      'rdv.new', 'Nouveau RDV · ' || new.city || ' (' || new.department || ')',
      public.paris_time(new.starts_at) || coalesce(' · ' || new.commission, ''), '/rdv/' || new.id);
  elsif new.status = 'claimed' and old.status = 'open' then
    select name into v_name from public.companies where id = new.claimed_by_company;
    perform public.notify_company(new.company_id, 'rdv.claimed', 'Ton RDV a été pris',
      v_name || ' a pris ton RDV du ' || public.paris_time(new.starts_at) || ' à ' || new.city || '.', '/rdv/' || new.id);
  elsif new.status = 'open' and old.status = 'claimed' then
    perform public.notify_company(new.company_id, 'rdv.released', 'RDV rendu',
      'Le RDV du ' || public.paris_time(new.starts_at) || ' à ' || new.city || ' est de nouveau disponible.', '/rdv/' || new.id);
  elsif new.status = 'cancelled' and old.status = 'claimed' then
    perform public.notify_company(old.claimed_by_company, 'rdv.cancelled', 'RDV annulé',
      'Le RDV du ' || public.paris_time(new.starts_at) || ' à ' || new.city || ' a été annulé : ' || coalesce(new.cancel_reason, ''), '/rdv/' || new.id);
  elsif new.starts_at <> old.starts_at and new.status = 'claimed' then
    perform public.notify_company(new.company_id, 'rdv.moved', 'RDV déplacé', 'Nouvelle date : ' || public.paris_time(new.starts_at), '/rdv/' || new.id);
    perform public.notify_company(new.claimed_by_company, 'rdv.moved', 'RDV déplacé', 'Nouvelle date : ' || public.paris_time(new.starts_at), '/rdv/' || new.id);
  end if;
  return new;
end;
$$;
create trigger appointments_notify after insert or update on public.appointments
  for each row execute function public.trg_appointment_notify();

create or replace function public.trg_job_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
  v_label text := case new.job_type when 'pv' then 'PV' when 'pac_air_eau' then 'PAC air-eau' when 'pac_air_air' then 'PAC air-air'
    when 'batterie' then 'Batterie' else 'Chantier' end;
begin
  if tg_op = 'INSERT' then
    perform public.notify_new_listing(new.department, new.company_id, array['equipe_pose', 'installateur']::public.company_type[], new.proposed_to,
      'job.new', case when new.proposed_to is null then 'Nouveau chantier · ' else 'Chantier proposé pour toi · ' end || v_label || ' · ' || new.city,
      new.power_or_model || ' · ' || new.price_eur || ' € HT au forfait', '/chantiers/' || new.id);
  elsif new.status = 'claimed' and old.status = 'open' then
    select name into v_name from public.companies where id = new.claimed_by_company;
    perform public.notify_company(new.company_id, 'job.claimed', 'Ton chantier a été pris',
      v_name || ' a pris le chantier ' || v_label || ' à ' || new.city || '. Pense à informer ton client de la sous-traitance.', '/chantiers/' || new.id);
  elsif new.status = 'finished' and old.status = 'in_progress' then
    perform public.notify_company(new.company_id, 'job.finished', 'Chantier terminé', 'Le chantier à ' || new.city || ' est terminé : tu peux le réceptionner.', '/chantiers/' || new.id);
  elsif new.client_informed_at is not null and old.client_informed_at is null then
    perform public.notify_company(new.claimed_by_company, 'job.ready', 'Chantier prêt à démarrer', 'Le client a été informé : tu peux démarrer le chantier à ' || new.city || '.', '/chantiers/' || new.id);
  elsif new.status = 'cancelled' and old.status = 'claimed' then
    perform public.notify_company(old.claimed_by_company, 'job.cancelled', 'Chantier annulé', 'Le chantier à ' || new.city || ' a été annulé.', '/chantiers/' || new.id);
  end if;
  return new;
end;
$$;
create trigger jobs_notify after insert or update on public.jobs
  for each row execute function public.trg_job_notify();

create or replace function public.trg_message_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_other uuid;
  v_sender text;
  v_url text;
begin
  if new.is_system then
    return new;
  end if;
  if new.appointment_id is not null then
    select case when a.company_id = new.sender_company then a.claimed_by_company else a.company_id end into v_other
    from public.appointments a where a.id = new.appointment_id;
    v_url := '/rdv/' || new.appointment_id;
  else
    select case when j.company_id = new.sender_company then j.claimed_by_company else j.company_id end into v_other
    from public.jobs j where j.id = new.job_id;
    v_url := '/chantiers/' || new.job_id;
  end if;
  select name into v_sender from public.companies where id = new.sender_company;
  if v_other is not null then
    perform public.notify_company(v_other, 'message', 'Message de ' || coalesce(v_sender, 'ton partenaire'), left(new.body, 140), v_url);
  end if;
  return new;
end;
$$;
create trigger messages_notify after insert on public.messages
  for each row execute function public.trg_message_notify();

create or replace function public.trg_company_status_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> old.status then
    perform public.notify_company(new.id, 'company.status',
      case new.status
        when 'verified' then 'Ton entreprise est vérifiée ✓'
        when 'rejected' then 'Inscription refusée'
        when 'suspended' then 'Compte suspendu'
        when 'struck_off' then 'Compte radié'
        else 'Statut de ton entreprise mis à jour' end,
      case when new.status = 'verified' then 'Tu peux maintenant prendre des RDV et des chantiers.' else coalesce(new.status_reason, '') end,
      '/compte');
  end if;
  return new;
end;
$$;
create trigger companies_status_notify after update of status on public.companies
  for each row execute function public.trg_company_status_notify();

create or replace function public.trg_document_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify_admins('admin.document', 'Document à contrôler', 'Un nouveau justificatif a été envoyé.', '/admin/entreprises/' || new.company_id);
  elsif new.status = 'rejected' and old.status <> 'rejected' then
    perform public.notify_company(new.company_id, 'document.rejected', 'Justificatif refusé', coalesce(new.review_reason, 'Envoie une nouvelle version.'), '/compte#justificatifs');
  end if;
  return new;
end;
$$;
create trigger documents_notify after insert or update of status on public.documents
  for each row execute function public.trg_document_notify();

create or replace function public.trg_report_notify()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.notify_admins('admin.report', 'Nouveau signalement', 'Un signalement attend ta décision.', '/admin/signalements');
  return new;
end;
$$;
create trigger reports_notify after insert on public.reports
  for each row execute function public.trg_report_notify();

-- ---------------------------------------------------------------------------
-- Daily: documents expiring within 30 days (once per document), and expired ones.
-- Claim rights are already blocked at expiry by company_can_claim().
-- ---------------------------------------------------------------------------
create or replace function public.document_expiry_alerts()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  r record;
  n integer := 0;
  v_label text;
begin
  for r in
    select d.* from public.documents d
    where d.status = 'approved'
      and d.expiry_alert_sent_at is null
      and d.expires_on <= current_date + 30
      -- only the latest approved document of each type matters
      and not exists (
        select 1 from public.documents d2
        where d2.company_id = d.company_id and d2.type = d.type and d2.status in ('approved', 'pending') and d2.expires_on > d.expires_on
      )
  loop
    v_label := case r.type when 'kbis' then 'Kbis' when 'urssaf' then 'attestation URSSAF' when 'rc_pro' then 'assurance RC pro'
      when 'decennale' then 'assurance décennale' else 'certificat RGE' end;
    perform public.notify_company(r.company_id, 'document.expiring',
      case when r.expires_on < current_date then 'Justificatif expiré : ' || v_label else 'Justificatif bientôt expiré : ' || v_label end,
      case when r.expires_on < current_date then 'Tu ne peux plus prendre de RDV ni de chantier. Envoie la nouvelle version.'
        else 'Il expire le ' || to_char(r.expires_on, 'DD/MM/YYYY') || '. Envoie la nouvelle version pour ne pas être bloqué.' end,
      '/compte#justificatifs');
    update public.documents set expiry_alert_sent_at = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.document_expiry_alerts() from public, anon, authenticated;
select cron.schedule('horszone-document-expiry-alerts', '13 7 * * *', 'select public.document_expiry_alerts()');

-- ---------------------------------------------------------------------------
-- Reliability: facts, not stars. Completed deals vs sanctioned reports.
-- ---------------------------------------------------------------------------
create or replace function public.company_reliability(p_companies uuid[])
returns table (company_id uuid, completed integer, sanctioned integer, score integer)
language sql stable security definer set search_path = ''
as $$
  with ids as (select unnest(p_companies) as id),
  done as (
    select ids.id,
      (select count(*) from public.appointments a
        where (a.company_id = ids.id or a.claimed_by_company = ids.id) and a.status = 'done' and a.outcome in ('honore', 'signe'))
      + (select count(*) from public.jobs j
        where (j.company_id = ids.id or j.claimed_by_company = ids.id) and j.status = 'accepted') as completed,
      (select count(*) from public.reports r where r.against_company = ids.id and r.status = 'sanctioned') as sanctioned
    from ids
  )
  select id, completed::int, sanctioned::int,
    case when completed + sanctioned < 3 then null
      else round(100.0 * completed / (completed + sanctioned))::int end
  from done;
$$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;
revoke all on public.notifications, public.push_subscriptions from anon, authenticated;

grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select, insert, delete on public.push_subscriptions to authenticated;
create policy push_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_insert on public.push_subscriptions for insert to authenticated with check (user_id = auth.uid());
create policy push_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

revoke execute on function public.company_reliability(uuid[]) from public, anon;
grant execute on function public.company_reliability(uuid[]) to authenticated;

alter publication supabase_realtime add table public.notifications;
