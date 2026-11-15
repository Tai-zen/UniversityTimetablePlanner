-- One academic profile per authenticated student.
create table if not exists public.student_profiles (
    user_id uuid primary key references auth.users(id) on delete cascade,
    faculty text not null,
    department text not null,
    programme text not null,
    programme_label text not null,
    level varchar(3) not null check (level ~ '^(100|200|300|400|500|600)$'),
    semester text not null check (semester in ('FIRST SEMESTER', 'SECOND SEMESTER')),
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

alter table public.student_profiles enable row level security;
revoke all on table public.student_profiles from anon;
grant select, insert, update, delete on table public.student_profiles to authenticated;

create policy "Students can view their own academic profile"
on public.student_profiles for select to authenticated
using (auth.uid() = user_id);

create policy "Students can create their own academic profile"
on public.student_profiles for insert to authenticated
with check (auth.uid() = user_id);

create policy "Students can update their own academic profile"
on public.student_profiles for update to authenticated
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

create policy "Students can delete their own academic profile"
on public.student_profiles for delete to authenticated
using (auth.uid() = user_id);

create or replace function public.set_student_profile_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger student_profiles_updated_at
before update on public.student_profiles
for each row execute function public.set_student_profile_updated_at();
