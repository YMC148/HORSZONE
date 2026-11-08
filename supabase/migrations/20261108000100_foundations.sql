-- Phase 1 — Foundations: profiles, companies, members, coverage, documents,
-- terms acceptance, settings, audit log. RLS on every table.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.company_type as enum ('regie', 'commercial', 'installateur', 'equipe_pose');
create type public.company_status as enum ('pending', 'verified', 'rejected', 'suspended', 'struck_off');
create type public.member_role as enum ('owner', 'member');
create type public.product as enum ('pv', 'pac', 'batterie', 'autre');
create type public.document_type as enum ('kbis', 'urssaf', 'rc_pro', 'decennale', 'rge');
create type public.document_status as enum ('pending', 'approved', 'rejected');

-- French department codes: 01-19, 21-95, 2A, 2B, 971-974, 976.
create or replace function public.is_valid_department(code text)
returns boolean
language sql
immutable
as $$
  select code ~ '^(0[1-9]|1[0-9]|[2-8][0-9]|9[0-5]|2A|2B|97[12346])$' and code <> '20';
$$;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text check (char_length(full_name) <= 120),
  phone text check (char_length(phone) <= 30),
  is_admin boolean not null default false,
  last_department text check (last_department is null or public.is_valid_department(last_department)),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Companies & members
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  siren char(9) not null unique check (siren ~ '^[0-9]{9}$'),
  name text not null check (char_length(name) between 2 and 160),
  type public.company_type not null,
  status public.company_status not null default 'pending',
  status_reason text,
  products public.product[] not null default '{}',
  phone text check (char_length(phone) <= 30),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  verified_at timestamptz,
  verified_by uuid references auth.users (id) on delete set null
);

create table public.company_members (
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (company_id, user_id),
  -- V1: one user belongs to exactly one company.
  unique (user_id)
);

create table public.company_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  invited_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (company_id, email)
);

create table public.company_departments (
  company_id uuid not null references public.companies (id) on delete cascade,
  department text not null check (public.is_valid_department(department)),
  primary key (company_id, department)
);
create index company_departments_department_idx on public.company_departments (department);

-- ---------------------------------------------------------------------------
-- Documents (justificatifs)
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  type public.document_type not null,
  storage_path text not null,
  file_name text,
  issued_on date,
  expires_on date not null,
  rge_qualification text, -- e.g. QualiPV, QualiPAC (RGE only)
  status public.document_status not null default 'pending',
  review_reason text,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index documents_company_idx on public.documents (company_id, type, created_at desc);
create index documents_expiry_idx on public.documents (expires_on) where status = 'approved';
create index documents_pending_idx on public.documents (created_at) where status = 'pending';

-- ---------------------------------------------------------------------------
-- Terms acceptance, settings, audit log
-- ---------------------------------------------------------------------------
create table public.terms_acceptances (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_version text not null,
  accepted_at timestamptz not null default now(),
  unique (user_id, terms_version)
);

create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.app_settings (key, value) values
  ('launch_free_mode', 'true'::jsonb),
  ('subscription_price_cents', '4900'::jsonb),
  ('terms_version', '"2026-11-provisoire"'::jsonb);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- Helper functions (security definer, used by RLS policies)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.my_company_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.company_id from public.company_members m where m.user_id = auth.uid();
$$;

create or replace function public.is_company_owner(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.company_members m
    where m.company_id = target and m.user_id = auth.uid() and m.role = 'owner'
  );
$$;

create or replace function public.setting(setting_key text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.value from public.app_settings s where s.key = setting_key;
$$;

-- Document types required for a given company type.
create or replace function public.required_document_types(ctype public.company_type)
returns public.document_type[]
language sql
immutable
as $$
  select case
    when ctype in ('installateur', 'equipe_pose')
      then array['kbis', 'urssaf', 'rc_pro', 'decennale', 'rge']::public.document_type[]
    else array['kbis', 'urssaf', 'rc_pro']::public.document_type[]
  end;
$$;

-- Required document types that have no approved, unexpired document.
create or replace function public.missing_documents(target uuid)
returns public.document_type[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(t order by t), '{}')
  from public.companies c
  cross join lateral unnest(public.required_document_types(c.type)) as t
  where c.id = target
    and not exists (
      select 1 from public.documents d
      where d.company_id = c.id
        and d.type = t
        and d.status = 'approved'
        and d.expires_on >= current_date
    );
$$;

-- Single source of truth for "may this company take an appointment / job?".
-- Checked server-side by every claim function (phase 2+).
create or replace function public.company_can_claim(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.companies c
    where c.id = target
      and c.status = 'verified'
      and cardinality(public.missing_documents(c.id)) = 0
  );
  -- Phase 4 adds: and (free mode or active subscription).
$$;

create or replace function public.write_audit(
  p_action text, p_target_type text, p_target_id text, p_details jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;
revoke execute on function public.write_audit(text, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- User-facing RPCs
-- ---------------------------------------------------------------------------

-- Create a company and make the caller its owner, atomically.
create or replace function public.create_company(
  p_siren text,
  p_name text,
  p_type public.company_type,
  p_products public.product[],
  p_departments text[],
  p_phone text,
  p_terms_version text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid;
  v_dep text;
  v_current_terms text;
begin
  if auth.uid() is null then
    raise exception 'Tu dois être connecté.' using errcode = '42501';
  end if;
  if exists (select 1 from public.company_members where user_id = auth.uid()) then
    raise exception 'Ton compte est déjà rattaché à une entreprise.' using errcode = 'P0001';
  end if;
  v_current_terms := public.setting('terms_version') #>> '{}';
  if p_terms_version is distinct from v_current_terms then
    raise exception 'Tu dois accepter les CGU en vigueur.' using errcode = 'P0001';
  end if;
  if p_siren !~ '^[0-9]{9}$' then
    raise exception 'Le SIREN doit contenir 9 chiffres.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.companies where siren = p_siren) then
    raise exception 'Cette entreprise existe déjà sur Hors Zone. Demande au responsable de t''inviter.' using errcode = 'P0001';
  end if;
  if coalesce(cardinality(p_departments), 0) = 0 then
    raise exception 'Choisis au moins un département.' using errcode = 'P0001';
  end if;

  insert into public.companies (siren, name, type, products, phone, created_by)
  values (p_siren, trim(p_name), p_type, coalesce(p_products, '{}'), nullif(trim(p_phone), ''), auth.uid())
  returning id into v_company;

  insert into public.company_members (company_id, user_id, role) values (v_company, auth.uid(), 'owner');

  foreach v_dep in array p_departments loop
    insert into public.company_departments (company_id, department)
    values (v_company, v_dep) on conflict do nothing;
  end loop;

  insert into public.terms_acceptances (user_id, terms_version)
  values (auth.uid(), p_terms_version) on conflict do nothing;

  return v_company;
end;
$$;

-- Accept a pending invitation matching the caller's e-mail.
create or replace function public.accept_invitation(p_invitation uuid, p_terms_version text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.company_invitations;
  v_email text;
begin
  select email into v_email from auth.users where id = auth.uid();
  select * into v_inv from public.company_invitations where id = p_invitation;
  if v_inv.id is null or lower(v_inv.email) <> lower(v_email) then
    raise exception 'Invitation introuvable.' using errcode = 'P0001';
  end if;
  if p_terms_version is distinct from (public.setting('terms_version') #>> '{}') then
    raise exception 'Tu dois accepter les CGU en vigueur.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.company_members where user_id = auth.uid()) then
    raise exception 'Ton compte est déjà rattaché à une entreprise.' using errcode = 'P0001';
  end if;
  insert into public.company_members (company_id, user_id, role) values (v_inv.company_id, auth.uid(), 'member');
  insert into public.terms_acceptances (user_id, terms_version)
  values (auth.uid(), p_terms_version) on conflict do nothing;
  delete from public.company_invitations where email = v_inv.email;
  return v_inv.company_id;
end;
$$;

create or replace function public.my_invitations()
returns table (id uuid, company_id uuid, company_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, c.id, c.name
  from public.company_invitations i
  join public.companies c on c.id = i.company_id
  join auth.users u on lower(u.email) = lower(i.email)
  where u.id = auth.uid();
$$;

create or replace function public.set_company_departments(p_departments text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
begin
  if v_company is null or not public.is_company_owner(v_company) then
    raise exception 'Seul le responsable de l''entreprise peut modifier les départements.' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_departments), 0) = 0 then
    raise exception 'Choisis au moins un département.' using errcode = 'P0001';
  end if;
  delete from public.company_departments where company_id = v_company;
  insert into public.company_departments (company_id, department)
  select v_company, d from unnest(p_departments) d on conflict do nothing;
end;
$$;

create or replace function public.remove_member(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := public.my_company_id();
begin
  if v_company is null or not public.is_company_owner(v_company) then
    raise exception 'Seul le responsable peut retirer un membre.' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'Tu ne peux pas te retirer toi-même.' using errcode = 'P0001';
  end if;
  delete from public.company_members where company_id = v_company and user_id = p_user and role = 'member';
end;
$$;

-- ---------------------------------------------------------------------------
-- Admin RPCs (every call is audited)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_company_status(
  p_company uuid, p_status public.company_status, p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.company_status;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  if p_status in ('rejected', 'suspended', 'struck_off') and coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique le motif : il sera montré à l''entreprise.' using errcode = 'P0001';
  end if;
  select status into v_old from public.companies where id = p_company for update;
  if v_old is null then
    raise exception 'Entreprise introuvable.' using errcode = 'P0001';
  end if;
  update public.companies
  set status = p_status,
      status_reason = nullif(trim(p_reason), ''),
      verified_at = case when p_status = 'verified' then now() else verified_at end,
      verified_by = case when p_status = 'verified' then auth.uid() else verified_by end
  where id = p_company;
  perform public.write_audit('company.status', 'company', p_company::text,
    jsonb_build_object('from', v_old, 'to', p_status, 'reason', p_reason));
end;
$$;

create or replace function public.admin_review_document(
  p_document uuid, p_approve boolean, p_reason text, p_expires_on date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  if not p_approve and coalesce(trim(p_reason), '') = '' then
    raise exception 'Indique pourquoi le document est refusé.' using errcode = 'P0001';
  end if;
  update public.documents
  set status = case when p_approve then 'approved'::public.document_status else 'rejected'::public.document_status end,
      review_reason = nullif(trim(p_reason), ''),
      expires_on = coalesce(p_expires_on, expires_on),
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_document;
  if not found then
    raise exception 'Document introuvable.' using errcode = 'P0001';
  end if;
  perform public.write_audit(case when p_approve then 'document.approve' else 'document.reject' end,
    'document', p_document::text, jsonb_build_object('reason', p_reason, 'expires_on', p_expires_on));
end;
$$;

create or replace function public.admin_set_setting(p_key text, p_value jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
begin
  if not public.is_admin() then
    raise exception 'Action réservée à l''administrateur.' using errcode = '42501';
  end if;
  select value into v_old from public.app_settings where key = p_key;
  if not found then
    raise exception 'Réglage inconnu.' using errcode = 'P0001';
  end if;
  update public.app_settings set value = p_value, updated_at = now(), updated_by = auth.uid() where key = p_key;
  perform public.write_audit('setting.update', 'setting', p_key, jsonb_build_object('from', v_old, 'to', p_value));
end;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.company_invitations enable row level security;
alter table public.company_departments enable row level security;
alter table public.documents enable row level security;
alter table public.terms_acceptances enable row level security;
alter table public.app_settings enable row level security;
alter table public.audit_log enable row level security;

-- Start from nothing, grant only what is needed.
revoke all on all tables in schema public from anon, authenticated;

-- profiles
grant select on public.profiles to authenticated;
grant update (full_name, phone, last_department) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.company_members m
      where m.user_id = profiles.id and m.company_id = public.my_company_id()
    )
  );
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- companies: public directory for logged-in pros (name, type, status).
grant select on public.companies to authenticated;
grant update (name, products, phone) on public.companies to authenticated;
create policy companies_select on public.companies for select to authenticated using (true);
create policy companies_update_owner on public.companies for update to authenticated
  using (public.is_company_owner(id)) with check (public.is_company_owner(id));

-- members
grant select on public.company_members to authenticated;
create policy members_select on public.company_members for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin());

-- invitations
grant select, insert, delete on public.company_invitations to authenticated;
create policy invitations_select on public.company_invitations for select to authenticated
  using (public.is_company_owner(company_id) or public.is_admin());
create policy invitations_insert on public.company_invitations for insert to authenticated
  with check (public.is_company_owner(company_id) and invited_by = auth.uid());
create policy invitations_delete on public.company_invitations for delete to authenticated
  using (public.is_company_owner(company_id));

-- departments: readable by all logged-in users (matching), written via RPC only.
grant select on public.company_departments to authenticated;
create policy departments_select on public.company_departments for select to authenticated using (true);

-- documents: own company + admin. Members upload; status is forced to pending.
grant select on public.documents to authenticated;
grant insert (company_id, type, storage_path, file_name, issued_on, expires_on, rge_qualification, uploaded_by)
  on public.documents to authenticated;
create policy documents_select on public.documents for select to authenticated
  using (company_id = public.my_company_id() or public.is_admin());
create policy documents_insert on public.documents for insert to authenticated
  with check (
    company_id = public.my_company_id()
    and uploaded_by = auth.uid()
    and status = 'pending'
    and storage_path like company_id::text || '/%'
  );

-- terms acceptances: read own.
grant select on public.terms_acceptances to authenticated;
create policy terms_select on public.terms_acceptances for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- settings: readable by logged-in users, written via admin RPC.
grant select on public.app_settings to authenticated;
create policy settings_select on public.app_settings for select to authenticated using (true);

-- audit log: admin only.
grant select on public.audit_log to authenticated;
create policy audit_select on public.audit_log for select to authenticated using (public.is_admin());

-- Functions: authenticated users only.
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_valid_department(text),
  public.is_admin(),
  public.my_company_id(),
  public.is_company_owner(uuid),
  public.setting(text),
  public.required_document_types(public.company_type),
  public.missing_documents(uuid),
  public.company_can_claim(uuid),
  public.create_company(text, text, public.company_type, public.product[], text[], text, text),
  public.accept_invitation(uuid, text),
  public.my_invitations(),
  public.set_company_departments(text[]),
  public.remove_member(uuid),
  public.admin_set_company_status(uuid, public.company_status, text),
  public.admin_review_document(uuid, boolean, text, date),
  public.admin_set_setting(text, jsonb)
to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private bucket for justificatifs, one folder per company.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760,
  array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

create policy documents_bucket_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'documents'
    and (storage.foldername(name))[1] = public.my_company_id()::text
  );
create policy documents_bucket_select on storage.objects for select to authenticated
  using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = public.my_company_id()::text or public.is_admin())
  );
