-- Phase 3 — Bourse Chantiers: fixed-price subcontracted installation jobs,
-- crew profiles and availability. Blocking rules (RGE, subcontracting rank) are enforced here.
-- Vocabulary: "chantier au forfait", "sous-traitance". Never labour hire.

create type public.job_type as enum ('pv', 'pac_air_eau', 'pac_air_air', 'batterie', 'autre');
create type public.building_type as enum ('maison_individuelle', 'autre');
create type public.job_status as enum ('open', 'claimed', 'in_progress', 'finished', 'accepted', 'cancelled', 'expired');

-- ---------------------------------------------------------------------------
-- Crew profiles & availability
-- ---------------------------------------------------------------------------
create table public.crew_profiles (
  company_id uuid primary key references public.companies (id) on delete cascade,
  installers_count smallint not null default 1 check (installers_count between 1 and 200),
  vehicles_count smallint not null default 1 check (vehicles_count between 0 and 200),
  job_types public.job_type[] not null default '{}',
  certifications text check (char_length(certifications) <= 300),
  description text check (char_length(description) <= 1000),
  photo_paths text[] not null default '{}' check (cardinality(photo_paths) <= 12),
  updated_at timestamptz not null default now()
);

create table public.crew_availability (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  department text not null check (public.is_valid_department(department)),
  date_from date not null,
  date_to date not null,
  note text check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  check (date_to >= date_from and date_to <= date_from + 90)
);
create index crew_availability_idx on public.crew_availability (department, date_to);

-- ---------------------------------------------------------------------------
-- Jobs
-- ---------------------------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  job_type public.job_type not null,
  power_or_model text not null check (char_length(power_or_model) between 1 and 120),
  department text not null check (public.is_valid_department(department)),
  city text not null check (char_length(city) between 1 and 100),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  date_from date not null,
  date_to date not null,
  duration_days numeric(4, 1) not null check (duration_days > 0 and duration_days <= 60),
  price_eur integer not null check (price_eur between 50 and 500000), -- fixed price, excl. VAT
  is_aided boolean not null,
  aid_types text[] not null default '{}' check (aid_types <@ array['maprimerenov', 'cee', 'eco_ptz']),
  building_type public.building_type not null,
  -- Rank of the publisher in the subcontracting chain: 0 = holds the client contract.
  publisher_rank smallint not null check (publisher_rank between 0 and 5),
  material_provided boolean not null,
  notes text check (char_length(notes) <= 1000),
  proposed_to uuid references public.companies (id) on delete set null, -- direct offer to one crew
  status public.job_status not null default 'open',
  claimed_by_company uuid references public.companies (id) on delete set null,
  claimed_by_user uuid references auth.users (id) on delete set null,
  claimed_at timestamptz,
  client_informed_at timestamptz, -- publisher confirms the client was told about the subcontracting
  started_at timestamptz,
  finished_at timestamptz,
  accepted_at timestamptz,
  finish_photo_paths text[] not null default '{}' check (cardinality(finish_photo_paths) <= 12),
  cancel_reason text,
  created_at timestamptz not null default now(),
  check (date_to >= date_from),
  check (not is_aided or cardinality(aid_types) > 0)
);
create index jobs_feed_idx on public.jobs (department, status, date_from);
create index jobs_company_idx on public.jobs (company_id, created_at desc);
create index jobs_claimer_idx on public.jobs (claimed_by_company, created_at desc);

create table public.job_claims (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.jobs (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  claimed_at timestamptz not null default now(),
  released_at timestamptz,
  release_reason text
);
create unique index job_claims_one_active on public.job_claims (job_id) where released_at is null;

-- Messages and reports can now belong to a job instead of a RDV.
alter table public.messages alter column appointment_id drop not null;
alter table public.messages add column job_id uuid references public.jobs (id) on delete cascade;
alter table public.messages add constraint messages_one_parent check ((appointment_id is null) <> (job_id is null));
create index messages_job_idx on public.messages (job_id, created_at);

alter table public.reports add column job_id uuid references public.jobs (id) on delete set null;
create unique index reports_unique_per_job on public.reports (job_id, reporter_company, kind) where job_id is not null;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- Which RGE qualifications cover which kind of installation.
create or replace function public.rge_covers(qualification text, jt public.job_type)
returns boolean
language sql immutable
as $$
  select case jt
    when 'pv' then qualification in ('QualiPV', 'Qualifelec RGE')
    when 'batterie' then qualification in ('QualiPV', 'Qualifelec RGE')
    when 'pac_air_eau' then qualification in ('QualiPAC', 'Qualibat RGE')
    when 'pac_air_air' then qualification in ('QualiPAC', 'Qualibat RGE')
    else qualification is not null
  end;
$$;

create or replace function public.company_has_valid_rge(target uuid, jt public.job_type)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.documents d
    where d.company_id = target and d.type = 'rge' and d.status = 'approved'
      and d.expires_on >= current_date and public.rge_covers(d.rge_qualification, jt)
  );
$$;

-- French law caps subcontracting at two ranks on publicly aided renovation of single-family homes.
-- Taker rank = publisher rank + 1, so the publisher must be at rank 0 or 1.
create or replace function public.subcontracting_rank_error(p_is_aided boolean, p_building public.building_type, p_publisher_rank smallint)
returns text
language sql immutable
as $$
  select case
    when p_is_aided and p_building = 'maison_individuelle' and p_publisher_rank >= 2 then
      'Publication refusée : tu es déjà sous-traitant de rang ' || p_publisher_rank
      || '. Sur un chantier financé par une aide publique en maison individuelle, la loi limite la sous-traitance à 2 rangs : '
      || 'l''équipe qui prendrait ce chantier serait au rang ' || (p_publisher_rank + 1) || '.'
    else null
  end;
$$;

create or replace function public.is_job_participant(target uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.jobs j
    where j.id = target and public.my_company_id() is not null
      and (j.company_id = public.my_company_id() or j.claimed_by_company = public.my_company_id())
  );
$$;

create or replace function public.post_job_system_message(p_job uuid, p_body text)
returns void
language sql security definer set search_path = ''
as $$ insert into public.messages (job_id, is_system, body) values (p_job, true, p_body); $$;
revoke execute on function public.post_job_system_message(uuid, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.publish_job(
  p_job_type public.job_type,
  p_power_or_model text,
  p_department text,
  p_city text,
  p_postal_code text,
  p_date_from date,
  p_date_to date,
  p_duration_days numeric,
  p_price_eur integer,
  p_is_aided boolean,
  p_aid_types text[],
  p_building_type public.building_type,
  p_publisher_rank smallint,
  p_material_provided boolean,
  p_notes text,
  p_proposed_to uuid default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
  v_rank_error text;
  v_id uuid;
begin
  if v_company is null or public.company_type_of(v_company) <> 'installateur' then
    raise exception 'Seuls les installateurs publient des chantiers.' using errcode = '42501';
  end if;
  if (select status from public.companies where id = v_company) in ('rejected', 'suspended', 'struck_off') then
    raise exception 'Ton compte ne permet pas de publier pour le moment.' using errcode = '42501';
  end if;
  v_rank_error := public.subcontracting_rank_error(p_is_aided, p_building_type, p_publisher_rank);
  if v_rank_error is not null then
    raise exception '%', v_rank_error using errcode = 'P0001';
  end if;
  if p_is_aided and coalesce(cardinality(p_aid_types), 0) = 0 then
    raise exception 'Précise l''aide publique : MaPrimeRénov'', CEE ou éco-PTZ.' using errcode = 'P0001';
  end if;
  if p_date_from < (now() at time zone 'Europe/Paris')::date then
    raise exception 'La date de début est déjà passée.' using errcode = 'P0001';
  end if;
  if p_date_to < p_date_from then
    raise exception 'La date de fin doit être après la date de début.' using errcode = 'P0001';
  end if;
  if left(p_postal_code, 2) <> left(p_department, 2) and p_department not in ('2A', '2B') then
    raise exception 'Le code postal ne correspond pas au département.' using errcode = 'P0001';
  end if;
  if p_proposed_to is not null and (
    public.company_type_of(p_proposed_to) is distinct from 'equipe_pose'
    or (select status from public.companies where id = p_proposed_to) <> 'verified'
  ) then
    raise exception 'Cette équipe ne peut pas recevoir de proposition.' using errcode = 'P0001';
  end if;

  insert into public.jobs (
    company_id, created_by, job_type, power_or_model, department, city, postal_code, date_from, date_to,
    duration_days, price_eur, is_aided, aid_types, building_type, publisher_rank, material_provided, notes, proposed_to
  ) values (
    v_company, auth.uid(), p_job_type, trim(p_power_or_model), p_department, trim(p_city), p_postal_code, p_date_from, p_date_to,
    p_duration_days, p_price_eur, p_is_aided, case when p_is_aided then p_aid_types else '{}' end, p_building_type,
    p_publisher_rank, p_material_provided, nullif(trim(p_notes), ''), p_proposed_to
  ) returning id into v_id;
  update public.profiles set last_department = p_department where id = auth.uid();
  return v_id;
end;
$$;

-- Atomic claim, same pattern as RDV. Aided jobs require a valid RGE covering the job type.
create or replace function public.claim_job(p_job uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
  v_job public.jobs;
  v_name text;
begin
  if v_company is null or public.company_type_of(v_company) not in ('equipe_pose', 'installateur') then
    raise exception 'Seuls les équipes de pose et les installateurs prennent des chantiers.' using errcode = '42501';
  end if;
  if not public.company_can_claim(v_company) then
    raise exception 'Ton entreprise doit être vérifiée, avec des justificatifs à jour, pour prendre un chantier.' using errcode = '42501';
  end if;

  select * into v_job from public.jobs where id = p_job for update;
  if v_job.id is null then
    raise exception 'Ce chantier n''existe plus.' using errcode = 'P0001';
  end if;
  if v_job.company_id = v_company then
    raise exception 'Tu ne peux pas prendre ton propre chantier.' using errcode = 'P0001';
  end if;
  if v_job.proposed_to is not null and v_job.proposed_to <> v_company then
    raise exception 'Ce chantier a été proposé à une autre équipe.' using errcode = '42501';
  end if;
  if v_job.status <> 'open' then
    raise exception 'Trop tard : ce chantier vient d''être pris par une autre équipe.' using errcode = 'P0001';
  end if;
  if v_job.date_to < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Les dates de ce chantier sont passées.' using errcode = 'P0001';
  end if;
  if v_job.is_aided and not public.company_has_valid_rge(v_company, v_job.job_type) then
    raise exception 'Ce chantier est financé par une aide publique : il faut un certificat RGE valide pour ce type de pose. Ajoute-le dans « Mon compte ».'
      using errcode = '42501';
  end if;

  update public.jobs
  set status = 'claimed', claimed_by_company = v_company, claimed_by_user = auth.uid(), claimed_at = now()
  where id = p_job;
  insert into public.job_claims (job_id, company_id, user_id) values (p_job, v_company, auth.uid());
  select name into v_name from public.companies where id = v_company;
  perform public.post_job_system_message(p_job, v_name || ' a pris ce chantier en sous-traitance au forfait. Rappel : le donneur d''ordre doit informer son client de la sous-traitance avant la signature.');
end;
$$;

create or replace function public.release_job(p_job uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job for update;
  if v_job.id is null or v_job.claimed_by_company is distinct from public.my_company_id() or v_job.status <> 'claimed' then
    raise exception 'Tu ne peux rendre que un chantier pris et pas encore démarré.' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique pourquoi tu rends ce chantier.' using errcode = 'P0001';
  end if;
  update public.job_claims set released_at = now(), release_reason = trim(p_reason) where job_id = p_job and released_at is null;
  update public.jobs set status = 'open', claimed_by_company = null, claimed_by_user = null, claimed_at = null, client_informed_at = null
  where id = p_job;
  perform public.post_job_system_message(p_job, 'Chantier rendu : ' || trim(p_reason) || '. Il est de nouveau disponible.');
end;
$$;

create or replace function public.cancel_job(p_job uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job for update;
  if v_job.id is null or v_job.company_id is distinct from public.my_company_id() then
    raise exception 'Seul l''installateur qui a publié ce chantier peut l''annuler.' using errcode = '42501';
  end if;
  if v_job.status not in ('open', 'claimed') then
    raise exception 'Un chantier démarré ne peut plus être annulé ici : utilise la discussion ou signale un problème.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique pourquoi tu annules ce chantier.' using errcode = 'P0001';
  end if;
  update public.job_claims set released_at = now(), release_reason = 'Annulé par le donneur d''ordre' where job_id = p_job and released_at is null;
  update public.jobs set status = 'cancelled', cancel_reason = trim(p_reason) where id = p_job;
  perform public.post_job_system_message(p_job, 'Chantier annulé par le donneur d''ordre : ' || trim(p_reason));
end;
$$;

-- Publisher confirms the client was informed of the subcontracting.
create or replace function public.confirm_client_informed(p_job uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.jobs set client_informed_at = now()
  where id = p_job and company_id = public.my_company_id() and status in ('claimed', 'in_progress') and client_informed_at is null;
  if not found then
    raise exception 'Action impossible sur ce chantier.' using errcode = '42501';
  end if;
  perform public.post_job_system_message(p_job, 'Le donneur d''ordre confirme avoir informé son client de la sous-traitance.');
end;
$$;

-- Progress: claimed (planned) → in_progress → finished (by the crew) → accepted (by the publisher).
create or replace function public.advance_job(p_job uuid, p_to public.job_status, p_photo_paths text[] default '{}')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
  v_mine uuid := public.my_company_id();
begin
  select * into v_job from public.jobs where id = p_job for update;
  if v_job.id is null or not public.is_job_participant(p_job) then
    raise exception 'Tu ne participes pas à ce chantier.' using errcode = '42501';
  end if;
  if p_to = 'in_progress' and v_job.status = 'claimed' and v_job.claimed_by_company = v_mine then
    if v_job.client_informed_at is null then
      raise exception 'Le donneur d''ordre doit d''abord confirmer avoir informé son client de la sous-traitance.' using errcode = 'P0001';
    end if;
    update public.jobs set status = 'in_progress', started_at = now() where id = p_job;
    perform public.post_job_system_message(p_job, 'Chantier démarré.');
  elsif p_to = 'finished' and v_job.status = 'in_progress' and v_job.claimed_by_company = v_mine then
    if coalesce(cardinality(p_photo_paths), 0) = 0 then
      raise exception 'Ajoute au moins une photo du chantier terminé.' using errcode = 'P0001';
    end if;
    if exists (select 1 from unnest(p_photo_paths) p where p not like v_mine::text || '/%') then
      raise exception 'Photos invalides.' using errcode = 'P0001';
    end if;
    update public.jobs set status = 'finished', finished_at = now(), finish_photo_paths = p_photo_paths where id = p_job;
    perform public.post_job_system_message(p_job, 'Chantier terminé : photos ajoutées. Le donneur d''ordre peut le réceptionner.');
  elsif p_to = 'accepted' and v_job.status = 'finished' and v_job.company_id = v_mine then
    update public.jobs set status = 'accepted', accepted_at = now() where id = p_job;
    perform public.post_job_system_message(p_job, 'Chantier réceptionné par le donneur d''ordre.');
  else
    raise exception 'Cette étape n''est pas possible maintenant.' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function public.report_job(p_job uuid, p_kind public.report_kind, p_details text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_job public.jobs;
  v_mine uuid := public.my_company_id();
  v_against uuid;
  v_id uuid;
begin
  select * into v_job from public.jobs where id = p_job;
  if v_job.id is null or not public.is_job_participant(p_job) then
    raise exception 'Tu ne participes pas à ce chantier.' using errcode = '42501';
  end if;
  v_against := case when v_job.company_id = v_mine then v_job.claimed_by_company else v_job.company_id end;
  if v_against is null then
    raise exception 'Personne n''a encore pris ce chantier.' using errcode = 'P0001';
  end if;
  if coalesce(trim(p_details), '') = '' then
    raise exception 'Explique ce qui s''est passé : l''admin en a besoin pour décider.' using errcode = 'P0001';
  end if;
  insert into public.reports (job_id, reporter_company, reporter_user, against_company, kind, details)
  values (p_job, v_mine, auth.uid(), v_against, p_kind, trim(p_details))
  returning id into v_id;
  return v_id;
exception when unique_violation then
  raise exception 'Tu as déjà fait ce signalement pour ce chantier.' using errcode = 'P0001';
end;
$$;

create or replace function public.upsert_crew_profile(
  p_installers smallint, p_vehicles smallint, p_job_types public.job_type[], p_certifications text, p_description text, p_photo_paths text[]
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
begin
  if v_company is null or public.company_type_of(v_company) <> 'equipe_pose' then
    raise exception 'Réservé aux équipes de pose.' using errcode = '42501';
  end if;
  if exists (select 1 from unnest(coalesce(p_photo_paths, '{}')) p where p not like v_company::text || '/%') then
    raise exception 'Photos invalides.' using errcode = 'P0001';
  end if;
  insert into public.crew_profiles (company_id, installers_count, vehicles_count, job_types, certifications, description, photo_paths, updated_at)
  values (v_company, p_installers, p_vehicles, coalesce(p_job_types, '{}'), nullif(trim(p_certifications), ''), nullif(trim(p_description), ''), coalesce(p_photo_paths, '{}'), now())
  on conflict (company_id) do update set
    installers_count = excluded.installers_count, vehicles_count = excluded.vehicles_count, job_types = excluded.job_types,
    certifications = excluded.certifications, description = excluded.description, photo_paths = excluded.photo_paths, updated_at = now();
end;
$$;

create or replace function public.expire_jobs()
returns integer
language sql security definer set search_path = ''
as $$
  with e as (
    update public.jobs set status = 'expired'
    where status = 'open' and date_to < (now() at time zone 'Europe/Paris')::date
    returning 1
  ) select count(*)::int from e;
$$;
revoke execute on function public.expire_jobs() from public, anon, authenticated;
select cron.schedule('horszone-expire-jobs', '7 0 * * *', 'select public.expire_jobs()');

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.crew_profiles enable row level security;
alter table public.crew_availability enable row level security;
alter table public.jobs enable row level security;
alter table public.job_claims enable row level security;
revoke all on public.crew_profiles, public.crew_availability, public.jobs, public.job_claims from anon, authenticated;

grant select on public.crew_profiles to authenticated;
create policy crew_profiles_select on public.crew_profiles for select to authenticated using (true);

grant select, insert, delete on public.crew_availability to authenticated;
create policy availability_select on public.crew_availability for select to authenticated using (true);
create policy availability_insert on public.crew_availability for insert to authenticated
  with check (company_id = public.my_company_id() and public.company_type_of(company_id) = 'equipe_pose');
create policy availability_delete on public.crew_availability for delete to authenticated
  using (company_id = public.my_company_id());

grant select on public.jobs to authenticated;
create policy jobs_select on public.jobs for select to authenticated
  using (
    (status = 'open' and (proposed_to is null or proposed_to = public.my_company_id()))
    or company_id = public.my_company_id()
    or claimed_by_company = public.my_company_id()
    or public.is_admin()
  );

grant select on public.job_claims to authenticated;
create policy job_claims_select on public.job_claims for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin()
    or exists (select 1 from public.jobs j where j.id = job_id and j.company_id = public.my_company_id()));

-- Messages: extend policies to jobs.
grant insert (job_id) on public.messages to authenticated;
drop policy messages_select on public.messages;
drop policy messages_insert on public.messages;
create policy messages_select on public.messages for select to authenticated
  using (
    (appointment_id is not null and public.is_appointment_participant(appointment_id))
    or (job_id is not null and public.is_job_participant(job_id))
    or public.is_admin()
  );
create policy messages_insert on public.messages for insert to authenticated
  with check (
    sender_user = auth.uid()
    and sender_company = public.my_company_id()
    and is_system = false
    and (
      (appointment_id is not null and public.is_appointment_participant(appointment_id)
        and exists (select 1 from public.appointments a where a.id = appointment_id and a.claimed_by_company is not null))
      or (job_id is not null and public.is_job_participant(job_id)
        and exists (select 1 from public.jobs j where j.id = job_id and j.claimed_by_company is not null))
    )
  );

-- Storage: public-to-members photos bucket (crew portfolio, end-of-job photos), one folder per company.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_company_id()::text);
create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos');
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = public.my_company_id()::text);

revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.rge_covers(text, public.job_type),
  public.company_has_valid_rge(uuid, public.job_type),
  public.subcontracting_rank_error(boolean, public.building_type, smallint),
  public.is_job_participant(uuid),
  public.publish_job(public.job_type, text, text, text, text, date, date, numeric, integer, boolean, text[],
    public.building_type, smallint, boolean, text, uuid),
  public.claim_job(uuid),
  public.release_job(uuid, text),
  public.cancel_job(uuid, text),
  public.confirm_client_informed(uuid),
  public.advance_job(uuid, public.job_status, text[]),
  public.report_job(uuid, public.report_kind, text),
  public.upsert_crew_profile(smallint, smallint, public.job_type[], text, text, text[])
to authenticated;

alter publication supabase_realtime add table public.jobs;
