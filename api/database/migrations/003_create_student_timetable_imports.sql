-- Store the latest extracted class and exam timetable for each student.
create table if not exists public.student_timetable_imports (
    id bigint generated always as identity primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    timetable_type text not null check (timetable_type in ('class', 'exam')),
    file_name text not null,
    extracted_text text not null,
    entries jsonb not null default '[]'::jsonb,
    updated_at timestamptz not null default now(),
    unique (user_id, timetable_type)
);

alter table public.student_timetable_imports enable row level security;
revoke all on table public.student_timetable_imports from anon, authenticated;
revoke all on sequence public.student_timetable_imports_id_seq from anon, authenticated;

-- The PHP API uses the server-side database connection after validating the
-- Supabase access token. Browser access is intentionally not granted.
