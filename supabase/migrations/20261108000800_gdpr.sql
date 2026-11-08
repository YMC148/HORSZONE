-- Phase 6 — GDPR: account deletion preparation and personal data export.

-- Called by the user (then the server deletes the auth user with the service role).
-- - If colleagues remain, the oldest member becomes the owner.
-- - If the user was the last member, the company is closed: open listings are cancelled and it can no longer act.
--   Its records (consent proofs, reports, audit) are kept, without the user's identity.
create or replace function public.prepare_account_deletion()
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_company uuid := public.my_company_id();
  v_role public.member_role;
  v_next uuid;
begin
  if v_user is null then
    raise exception 'Tu dois être connecté.' using errcode = '42501';
  end if;
  if v_company is null then
    return 'no_company';
  end if;
  select role into v_role from public.company_members where user_id = v_user;
  select user_id into v_next from public.company_members
  where company_id = v_company and user_id <> v_user order by created_at limit 1;

  if v_next is not null then
    if v_role = 'owner' then
      update public.company_members set role = 'owner' where company_id = v_company and user_id = v_next;
    end if;
    perform public.write_audit('account.delete', 'user', v_user::text, jsonb_build_object('company', v_company, 'new_owner', v_next));
    return 'transferred';
  end if;

  -- Last member: close the company.
  update public.appointments set status = 'cancelled', cancel_reason = 'Compte fermé'
  where company_id = v_company and status in ('open', 'claimed');
  update public.jobs set status = 'cancelled', cancel_reason = 'Compte fermé'
  where company_id = v_company and status in ('open', 'claimed');
  delete from public.appointment_contacts c using public.appointments a
  where a.id = c.appointment_id and a.company_id = v_company and a.status = 'cancelled';
  delete from public.crew_availability where company_id = v_company;
  delete from public.company_invitations where company_id = v_company;
  update public.companies set status = 'struck_off', status_reason = 'Compte fermé à la demande de son titulaire'
  where id = v_company;
  perform public.write_audit('account.delete', 'user', v_user::text, jsonb_build_object('company', v_company, 'company_closed', true));
  return 'company_closed';
end;
$$;

revoke execute on function public.prepare_account_deletion() from public, anon;
grant execute on function public.prepare_account_deletion() to authenticated;
