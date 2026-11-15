-- Curriculum cache and diagnostic tables for the PHP API.
-- The API connects with server-side PostgreSQL credentials; these tables are
-- not intended to be accessed directly by the browser through the Supabase Data API.

create table if not exists public.portal_options (
    id smallint primary key check (id = 1),
    programmes jsonb not null,
    levels jsonb not null,
    updated_at timestamptz not null default now()
);

create table if not exists public.curricula (
    programme text not null,
    level text not null,
    data jsonb not null,
    updated_at timestamptz not null default now(),
    primary key (programme, level)
);

create table if not exists public.request_logs (
    id bigint generated always as identity primary key,
    programme text,
    level text,
    error_type varchar(80) not null,
    error_message varchar(1500) not null,
    created_at timestamptz not null default now()
);

create index if not exists request_logs_created_at_idx
    on public.request_logs (created_at desc);

alter table public.portal_options enable row level security;
alter table public.curricula enable row level security;
alter table public.request_logs enable row level security;

-- No browser roles are granted direct access. The trusted PHP API uses its
-- private database connection and never sends database credentials to React.
revoke all on table public.portal_options from anon, authenticated;
revoke all on table public.curricula from anon, authenticated;
revoke all on table public.request_logs from anon, authenticated;
revoke all on sequence public.request_logs_id_seq from anon, authenticated;
