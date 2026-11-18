-- Named timetable arrangements for students to save and compare.
create table if not exists public.student_timetable_profiles (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    name text not null check (length(trim(name)) > 0),
    entries jsonb not null default '[]'::jsonb,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    unique (user_id, name)
);

create index if not exists student_timetable_profiles_user_updated_idx
    on public.student_timetable_profiles (user_id, updated_at desc);

alter table public.student_timetable_profiles enable row level security;
grant select, insert, update, delete on public.student_timetable_profiles to authenticated;
revoke all on public.student_timetable_profiles from anon;

create policy "Students can view their own timetable profiles"
on public.student_timetable_profiles for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Students can create their own timetable profiles"
on public.student_timetable_profiles for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Students can update their own timetable profiles"
on public.student_timetable_profiles for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Students can delete their own timetable profiles"
on public.student_timetable_profiles for delete to authenticated
using ((select auth.uid()) = user_id);
