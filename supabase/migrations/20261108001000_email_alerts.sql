-- E-mail alerts (complement to web push, which many iPhone users never enable).
-- New listings are e-mailed in digests (opt-out per user); important events are always e-mailed.

alter table public.profiles
  add column notify_email boolean not null default true,
  add column last_email_at timestamptz;
grant update (notify_email) on public.profiles to authenticated;

alter table public.notifications
  add column email_status text not null default 'skipped' check (email_status in ('pending', 'sent', 'skipped'));
create index notifications_email_pending_idx on public.notifications (user_id, id) where email_status = 'pending';

create or replace function public.trg_notification_email()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.kind in ('rdv.new', 'job.new') then
    if exists (select 1 from public.profiles p where p.id = new.user_id and p.notify_email) then
      new.email_status := 'pending';
    end if;
  elsif new.kind in (
    'rdv.claimed', 'rdv.cancelled', 'rdv.moved', 'rdv.released',
    'job.claimed', 'job.cancelled', 'job.finished',
    'document.expiring', 'document.rejected', 'company.status',
    'billing.past_due', 'billing.ended'
  ) then
    new.email_status := 'pending';
  end if;
  return new;
end;
$$;
create trigger notifications_email before insert on public.notifications
  for each row execute function public.trg_notification_email();
