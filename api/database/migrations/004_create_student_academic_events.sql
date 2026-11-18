-- Academic calendar and reminders owned by individual students.
create table if not exists public.student_academic_events (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    title text not null check (length(trim(title)) > 0),
    description text not null default '',
    event_type text not null check (event_type in ('resumption', 'registration', 'lecture', 'assignment', 'test', 'exam', 'other')),
    starts_at timestamptz not null,
    ends_at timestamptz,
    reminder_minutes integer not null default 15 check (reminder_minutes in (0, 5, 15, 30, 60, 1440, 10080)),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check (ends_at is null or ends_at >= starts_at)
);

create index if not exists student_academic_events_user_start_idx
    on public.student_academic_events (user_id, starts_at);

alter table public.student_academic_events enable row level security;
grant select, insert, update, delete on public.student_academic_events to authenticated;
revoke all on public.student_academic_events from anon;

create policy "Students can view their own academic events"
on public.student_academic_events for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Students can create their own academic events"
on public.student_academic_events for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Students can update their own academic events"
on public.student_academic_events for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Students can delete their own academic events"
on public.student_academic_events for delete to authenticated
using ((select auth.uid()) = user_id);

create or replace function public.set_student_academic_event_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger student_academic_events_updated_at
before update on public.student_academic_events
for each row execute function public.set_student_academic_event_updated_at();
