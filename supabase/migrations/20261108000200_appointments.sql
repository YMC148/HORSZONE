-- Phase 2 — Bourse RDV: appointments, encrypted client contacts, atomic claim,
-- messaging, outcomes and reports. RLS on every table.

create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.appointment_status as enum ('open', 'claimed', 'cancelled', 'expired', 'done');
create type public.housing_type as enum ('maison', 'appartement', 'autre');
create type public.income_bracket as enum ('tres_modeste', 'modeste', 'intermediaire', 'superieur', 'inconnu');
-- No "cold outbound call" option on purpose: canvassing is banned for energy renovation.
create type public.appointment_origin as enum ('formulaire_web', 'recommandation', 'salon', 'rappel_client', 'autre');
create type public.consent_channel as enum ('formulaire_web', 'telephone_entrant', 'en_personne', 'email', 'autre');
create type public.appointment_outcome as enum ('honore', 'signe', 'client_absent', 'fausses_infos');
create type public.report_kind as enum ('client_absent', 'fausses_infos', 'rdv_non_honore', 'comportement', 'autre');
create type public.report_status as enum ('open', 'sanctioned', 'dismissed');

-- ---------------------------------------------------------------------------
-- Appointments (public part, visible in the feed)
-- ---------------------------------------------------------------------------
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  starts_at timestamptz not null,
  department text not null check (public.is_valid_department(department)),
  city text not null check (char_length(city) between 1 and 100),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  product public.product not null,
  housing_type public.housing_type not null,
  is_owner boolean not null,
  income_bracket public.income_bracket not null default 'inconnu',
  energy_bill_monthly integer check (energy_bill_monthly between 0 and 10000),
  notes text check (char_length(notes) <= 1000),
  commission text check (char_length(commission) <= 200),
  -- Origin and consent proof are mandatory and kept (canvassing compliance).
  origin public.appointment_origin not null,
  origin_details text check (char_length(origin_details) <= 200),
  consent_at timestamptz not null,
  consent_channel public.consent_channel not null,
  consent_third_party boolean not null,
  status public.appointment_status not null default 'open',
  claimed_by_company uuid references public.companies (id) on delete set null,
  claimed_by_user uuid references auth.users (id) on delete set null,
  claimed_at timestamptz,
  outcome public.appointment_outcome,
  outcome_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  constraint consent_third_party_required check (consent_third_party),
  constraint origin_details_when_other check (origin <> 'autre' or coalesce(trim(origin_details), '') <> ''),
  constraint consent_before_publication check (consent_at <= created_at + interval '1 minute'),
  constraint claimed_fields check (
    (status in ('claimed', 'done')) = (claimed_by_company is not null)
    or status = 'cancelled'
  )
);
create index appointments_feed_idx on public.appointments (department, status, starts_at);
create index appointments_company_idx on public.appointments (company_id, starts_at desc);
create index appointments_claimer_idx on public.appointments (claimed_by_company, starts_at desc);

-- Client contact details: AES-256-GCM ciphertext produced by the app server.
-- Only the publisher and the current taker can read the row; the key never reaches the database.
create table public.appointment_contacts (
  appointment_id uuid primary key references public.appointments (id) on delete cascade,
  ciphertext text not null,
  purge_after date not null,
  created_at timestamptz not null default now()
);
create index appointment_contacts_purge_idx on public.appointment_contacts (purge_after);

-- Claim history (a taker can give an appointment back before it happens).
create table public.appointment_claims (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  claimed_at timestamptz not null default now(),
  released_at timestamptz,
  release_reason text
);
-- Database-level guarantee: at most one active claim per appointment.
create unique index appointment_claims_one_active on public.appointment_claims (appointment_id) where released_at is null;
create index appointment_claims_company_idx on public.appointment_claims (company_id, claimed_at desc);

create table public.messages (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  sender_user uuid references auth.users (id) on delete set null,
  sender_company uuid references public.companies (id) on delete set null,
  is_system boolean not null default false,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index messages_appointment_idx on public.messages (appointment_id, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid references public.appointments (id) on delete set null,
  reporter_company uuid not null references public.companies (id) on delete cascade,
  reporter_user uuid references auth.users (id) on delete set null,
  against_company uuid not null references public.companies (id) on delete cascade,
  kind public.report_kind not null,
  details text check (char_length(details) <= 2000),
  status public.report_status not null default 'open',
  decision_note text,
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index reports_open_idx on public.reports (created_at) where status = 'open';
create index reports_against_idx on public.reports (against_company);
-- One report of a given kind per appointment and reporter.
create unique index reports_unique_per_appointment on public.reports (appointment_id, reporter_company, kind)
  where appointment_id is not null;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.company_type_of(target uuid)
returns public.company_type
language sql stable security definer set search_path = ''
as $$ select c.type from public.companies c where c.id = target; $$;

create or replace function public.is_appointment_participant(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.appointments a
    where a.id = target
      and public.my_company_id() is not null
      and (a.company_id = public.my_company_id() or a.claimed_by_company = public.my_company_id())
  );
$$;

create or replace function public.post_system_message(p_appointment uuid, p_body text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.messages (appointment_id, is_system, body) values (p_appointment, true, p_body);
$$;
revoke execute on function public.post_system_message(uuid, text) from public, anon, authenticated;

create or replace function public.paris_time(ts timestamptz)
returns text
language sql stable
as $$ select to_char(ts at time zone 'Europe/Paris', 'DD/MM/YYYY à HH24"h"MI'); $$;

-- ---------------------------------------------------------------------------
-- Publish
-- ---------------------------------------------------------------------------
create or replace function public.publish_appointment(
  p_starts_at timestamptz,
  p_department text,
  p_city text,
  p_postal_code text,
  p_product public.product,
  p_housing_type public.housing_type,
  p_is_owner boolean,
  p_income_bracket public.income_bracket,
  p_energy_bill_monthly integer,
  p_notes text,
  p_commission text,
  p_origin public.appointment_origin,
  p_origin_details text,
  p_consent_at timestamptz,
  p_consent_channel public.consent_channel,
  p_consent_third_party boolean,
  p_contact_ciphertext text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
  v_type public.company_type;
  v_status public.company_status;
  v_id uuid;
begin
  if v_company is null then
    raise exception 'Crée d''abord ton entreprise.' using errcode = '42501';
  end if;
  select type, status into v_type, v_status from public.companies where id = v_company;
  if v_type not in ('regie', 'commercial') then
    raise exception 'Seules les régies et les commerciaux publient des RDV.' using errcode = '42501';
  end if;
  if v_status in ('rejected', 'suspended', 'struck_off') then
    raise exception 'Ton compte ne permet pas de publier pour le moment.' using errcode = '42501';
  end if;
  if p_origin is null then
    raise exception 'Indique l''origine du RDV.' using errcode = 'P0001';
  end if;
  if p_consent_at is null or p_consent_channel is null or p_consent_third_party is not true then
    raise exception 'Le consentement du client est obligatoire : il doit avoir accepté d''être recontacté par un autre professionnel.' using errcode = 'P0001';
  end if;
  if p_consent_at > now() + interval '1 minute' then
    raise exception 'La date du consentement ne peut pas être dans le futur.' using errcode = 'P0001';
  end if;
  if p_starts_at <= now() then
    raise exception 'La date du RDV est déjà passée.' using errcode = 'P0001';
  end if;
  if p_starts_at > now() + interval '90 days' then
    raise exception 'Le RDV doit avoir lieu dans les 90 prochains jours.' using errcode = 'P0001';
  end if;
  if left(p_postal_code, 2) <> left(p_department, 2) and p_department not in ('2A', '2B') then
    raise exception 'Le code postal ne correspond pas au département.' using errcode = 'P0001';
  end if;
  if coalesce(p_contact_ciphertext, '') !~ '^v1:' then
    raise exception 'Coordonnées du client manquantes.' using errcode = 'P0001';
  end if;

  insert into public.appointments (
    company_id, created_by, starts_at, department, city, postal_code, product, housing_type, is_owner,
    income_bracket, energy_bill_monthly, notes, commission, origin, origin_details,
    consent_at, consent_channel, consent_third_party
  ) values (
    v_company, auth.uid(), p_starts_at, p_department, trim(p_city), p_postal_code, p_product, p_housing_type, p_is_owner,
    coalesce(p_income_bracket, 'inconnu'), p_energy_bill_monthly, nullif(trim(p_notes), ''), nullif(trim(p_commission), ''),
    p_origin, nullif(trim(p_origin_details), ''), p_consent_at, p_consent_channel, p_consent_third_party
  ) returning id into v_id;

  insert into public.appointment_contacts (appointment_id, ciphertext, purge_after)
  values (v_id, p_contact_ciphertext, ((p_starts_at at time zone 'Europe/Paris')::date + 90));

  update public.profiles set last_department = p_department where id = auth.uid();
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Claim — atomic: the row is locked, so two simultaneous clicks cannot both win.
-- ---------------------------------------------------------------------------
create or replace function public.claim_appointment(p_appointment uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
  v_appt public.appointments;
  v_name text;
begin
  if v_company is null then
    raise exception 'Crée d''abord ton entreprise.' using errcode = '42501';
  end if;
  if public.company_type_of(v_company) not in ('regie', 'commercial', 'installateur') then
    raise exception 'Ton type de compte ne permet pas de prendre des RDV.' using errcode = '42501';
  end if;
  if not public.company_can_claim(v_company) then
    raise exception 'Ton entreprise doit être vérifiée, avec des justificatifs à jour, pour prendre un RDV.' using errcode = '42501';
  end if;

  select * into v_appt from public.appointments where id = p_appointment for update;
  if v_appt.id is null then
    raise exception 'Ce RDV n''existe plus.' using errcode = 'P0001';
  end if;
  if v_appt.company_id = v_company then
    raise exception 'Tu ne peux pas prendre ton propre RDV.' using errcode = 'P0001';
  end if;
  if v_appt.status <> 'open' then
    raise exception 'Trop tard : ce RDV vient d''être pris par un autre pro.' using errcode = 'P0001';
  end if;
  if v_appt.starts_at <= now() then
    raise exception 'Ce RDV est passé.' using errcode = 'P0001';
  end if;

  update public.appointments
  set status = 'claimed', claimed_by_company = v_company, claimed_by_user = auth.uid(), claimed_at = now()
  where id = p_appointment;
  insert into public.appointment_claims (appointment_id, company_id, user_id) values (p_appointment, v_company, auth.uid());

  select name into v_name from public.companies where id = v_company;
  perform public.post_system_message(p_appointment, v_name || ' a pris ce RDV. Mettez-vous d''accord ici sur la commission.');
end;
$$;

-- Taker gives the appointment back (before it happens). It goes back to the feed.
create or replace function public.release_appointment(p_appointment uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment for update;
  if v_appt.id is null or v_appt.claimed_by_company is distinct from public.my_company_id() or v_appt.status <> 'claimed' then
    raise exception 'Tu n''as pas pris ce RDV.' using errcode = '42501';
  end if;
  if v_appt.starts_at <= now() then
    raise exception 'Le RDV a déjà eu lieu : indique plutôt comment il s''est passé.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique pourquoi tu rends ce RDV.' using errcode = 'P0001';
  end if;
  update public.appointment_claims set released_at = now(), release_reason = trim(p_reason)
  where appointment_id = p_appointment and released_at is null;
  update public.appointments
  set status = 'open', claimed_by_company = null, claimed_by_user = null, claimed_at = null
  where id = p_appointment;
  perform public.post_system_message(p_appointment, 'Le RDV a été rendu : ' || trim(p_reason) || '. Il est de nouveau disponible.');
end;
$$;

-- Publisher cancels (client cancelled, duplicate…).
create or replace function public.cancel_appointment(p_appointment uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment for update;
  if v_appt.id is null or v_appt.company_id is distinct from public.my_company_id() then
    raise exception 'Seule l''entreprise qui a publié ce RDV peut l''annuler.' using errcode = '42501';
  end if;
  if v_appt.status not in ('open', 'claimed') then
    raise exception 'Ce RDV ne peut plus être annulé.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique pourquoi tu annules ce RDV.' using errcode = 'P0001';
  end if;
  update public.appointment_claims set released_at = now(), release_reason = 'Annulé par le publieur'
  where appointment_id = p_appointment and released_at is null;
  update public.appointments set status = 'cancelled', cancel_reason = trim(p_reason) where id = p_appointment;
  perform public.post_system_message(p_appointment, 'RDV annulé par le publieur : ' || trim(p_reason));
end;
$$;

-- Either party moves the appointment, after agreeing in the chat.
create or replace function public.reschedule_appointment(p_appointment uuid, p_starts_at timestamptz)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment for update;
  if v_appt.id is null or v_appt.status <> 'claimed' or not public.is_appointment_participant(p_appointment) then
    raise exception 'Seuls le publieur et le preneur peuvent déplacer ce RDV.' using errcode = '42501';
  end if;
  if v_appt.outcome is not null then
    raise exception 'Le RDV a déjà eu lieu.' using errcode = 'P0001';
  end if;
  if p_starts_at <= now() or p_starts_at > now() + interval '90 days' then
    raise exception 'Choisis une nouvelle date dans les 90 prochains jours.' using errcode = 'P0001';
  end if;
  update public.appointments set starts_at = p_starts_at where id = p_appointment;
  update public.appointment_contacts
  set purge_after = greatest(purge_after, (p_starts_at at time zone 'Europe/Paris')::date + 90)
  where appointment_id = p_appointment;
  perform public.post_system_message(p_appointment,
    'RDV déplacé d''un commun accord : ' || public.paris_time(v_appt.starts_at) || ' → ' || public.paris_time(p_starts_at) || '.');
end;
$$;

-- Taker reports how it went. "client absent" / "fausses infos" open a report against the publisher.
create or replace function public.set_appointment_outcome(p_appointment uuid, p_outcome public.appointment_outcome, p_details text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
begin
  select * into v_appt from public.appointments where id = p_appointment for update;
  if v_appt.id is null or v_appt.claimed_by_company is distinct from public.my_company_id() or v_appt.status <> 'claimed' then
    raise exception 'Seul le preneur peut indiquer comment s''est passé le RDV.' using errcode = '42501';
  end if;
  if v_appt.starts_at > now() then
    raise exception 'Le RDV n''a pas encore eu lieu.' using errcode = 'P0001';
  end if;
  update public.appointments set status = 'done', outcome = p_outcome, outcome_at = now() where id = p_appointment;
  if p_outcome in ('client_absent', 'fausses_infos') then
    insert into public.reports (appointment_id, reporter_company, reporter_user, against_company, kind, details)
    values (p_appointment, v_appt.claimed_by_company, auth.uid(), v_appt.company_id, p_outcome::text::public.report_kind, nullif(trim(p_details), ''))
    on conflict do nothing;
  end if;
  perform public.post_system_message(p_appointment, 'Le preneur a indiqué : ' || case p_outcome
    when 'honore' then 'RDV honoré.'
    when 'signe' then 'RDV signé !'
    when 'client_absent' then 'client absent (signalement envoyé à Hors Zone).'
    when 'fausses_infos' then 'fausses informations (signalement envoyé à Hors Zone).'
  end);
end;
$$;

-- Generic report (e.g. publisher: "the taker did not show up"). The admin decides.
create or replace function public.report_appointment(p_appointment uuid, p_kind public.report_kind, p_details text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_appt public.appointments;
  v_mine uuid := public.my_company_id();
  v_against uuid;
  v_id uuid;
begin
  select * into v_appt from public.appointments where id = p_appointment;
  if v_appt.id is null or not public.is_appointment_participant(p_appointment) then
    raise exception 'Tu ne participes pas à ce RDV.' using errcode = '42501';
  end if;
  v_against := case when v_appt.company_id = v_mine then v_appt.claimed_by_company else v_appt.company_id end;
  if v_against is null then
    raise exception 'Personne n''a encore pris ce RDV.' using errcode = 'P0001';
  end if;
  if p_kind = 'rdv_non_honore' and (v_appt.company_id <> v_mine or v_appt.starts_at > now()) then
    raise exception 'Seul le publieur peut signaler un RDV non honoré, une fois l''heure passée.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_details), '') = '' then
    raise exception 'Explique ce qui s''est passé : l''admin en a besoin pour décider.' using errcode = 'P0001';
  end if;
  insert into public.reports (appointment_id, reporter_company, reporter_user, against_company, kind, details)
  values (p_appointment, v_mine, auth.uid(), v_against, p_kind, trim(p_details))
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'Tu as déjà fait ce signalement pour ce RDV.' using errcode = 'P0001';
end;
$$;

-- Admin decision on a report. A sanction suspends or strikes off the company in the same transaction.
create or replace function public.admin_resolve_report(
  p_report uuid, p_decision public.report_status, p_note text, p_sanction public.company_status default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_report public.reports;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  if p_decision = 'open' then
    raise exception 'Choisis une décision.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Indique le motif de ta décision.' using errcode = 'P0001';
  end if;
  select * into v_report from public.reports where id = p_report for update;
  if v_report.id is null then
    raise exception 'Signalement introuvable.' using errcode = 'P0001';
  end if;
  update public.reports
  set status = p_decision, decision_note = trim(p_note), resolved_by = auth.uid(), resolved_at = now()
  where id = p_report;
  if p_decision = 'sanctioned' and p_sanction in ('suspended', 'struck_off') then
    perform public.admin_set_company_status(v_report.against_company, p_sanction, trim(p_note));
  end if;
  perform public.write_audit('report.resolve', 'report', p_report::text,
    jsonb_build_object('decision', p_decision, 'sanction', p_sanction, 'note', p_note));
end;
$$;

-- ---------------------------------------------------------------------------
-- Scheduled jobs: expire unclaimed RDV, purge client contacts 90 days after the RDV.
-- ---------------------------------------------------------------------------
create or replace function public.expire_appointments()
returns integer
language sql security definer set search_path = ''
as $$
  with e as (
    update public.appointments set status = 'expired'
    where status = 'open' and starts_at <= now()
    returning 1
  ) select count(*)::int from e;
$$;

create or replace function public.purge_appointment_contacts()
returns integer
language sql security definer set search_path = ''
as $$
  with d as (
    delete from public.appointment_contacts where purge_after < (now() at time zone 'Europe/Paris')::date
    returning 1
  ) select count(*)::int from d;
$$;
revoke execute on function public.expire_appointments(), public.purge_appointment_contacts() from public, anon, authenticated;

select cron.schedule('horszone-expire-appointments', '*/5 * * * *', 'select public.expire_appointments()');
select cron.schedule('horszone-purge-contacts', '17 3 * * *', 'select public.purge_appointment_contacts()');

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.appointments enable row level security;
alter table public.appointment_contacts enable row level security;
alter table public.appointment_claims enable row level security;
alter table public.messages enable row level security;
alter table public.reports enable row level security;

revoke all on public.appointments, public.appointment_contacts, public.appointment_claims, public.messages, public.reports
  from anon, authenticated;

-- Feed: open RDV are visible to every logged-in pro (no contact details here).
-- Claimed / past RDV: only publisher, taker and admin.
grant select on public.appointments to authenticated;
create policy appointments_select on public.appointments for select to authenticated
  using (
    status = 'open'
    or company_id = public.my_company_id()
    or claimed_by_company = public.my_company_id()
    or public.is_admin()
  );

-- Contacts: publisher and current taker only. Not even the admin reads them by default.
grant select on public.appointment_contacts to authenticated;
create policy contacts_select on public.appointment_contacts for select to authenticated
  using (
    exists (
      select 1 from public.appointments a
      where a.id = appointment_contacts.appointment_id
        and public.my_company_id() is not null
        and (a.company_id = public.my_company_id() or (a.claimed_by_company = public.my_company_id() and a.status in ('claimed', 'done')))
    )
  );

grant select on public.appointment_claims to authenticated;
create policy claims_select on public.appointment_claims for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin()
    or exists (select 1 from public.appointments a where a.id = appointment_id and a.company_id = public.my_company_id()));

-- Messages: participants read and write; sender identity is forced.
grant select on public.messages to authenticated;
grant insert (appointment_id, sender_user, sender_company, body) on public.messages to authenticated;
create policy messages_select on public.messages for select to authenticated
  using (public.is_appointment_participant(appointment_id) or public.is_admin());
create policy messages_insert on public.messages for insert to authenticated
  with check (
    public.is_appointment_participant(appointment_id)
    and sender_user = auth.uid()
    and sender_company = public.my_company_id()
    and is_system = false
    and exists (select 1 from public.appointments a where a.id = appointment_id and a.claimed_by_company is not null)
  );

grant select on public.reports to authenticated;
create policy reports_select on public.reports for select to authenticated
  using (reporter_company = public.my_company_id() or public.is_admin());

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.company_type_of(uuid),
  public.is_appointment_participant(uuid),
  public.paris_time(timestamptz),
  public.publish_appointment(timestamptz, text, text, text, public.product, public.housing_type, boolean,
    public.income_bracket, integer, text, text, public.appointment_origin, text, timestamptz, public.consent_channel, boolean, text),
  public.claim_appointment(uuid),
  public.release_appointment(uuid, text),
  public.cancel_appointment(uuid, text),
  public.reschedule_appointment(uuid, timestamptz),
  public.set_appointment_outcome(uuid, public.appointment_outcome, text),
  public.report_appointment(uuid, public.report_kind, text),
  public.admin_resolve_report(uuid, public.report_status, text, public.company_status)
to authenticated;

-- Live feed and chat.
alter publication supabase_realtime add table public.appointments, public.messages;
