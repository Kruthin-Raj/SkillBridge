-- Run once in the Supabase SQL editor. Running it again changes nothing.

-- ---------------------------------------------------------------------------
-- One-time codes and college requests
-- The API can run as several short-lived copies, so neither may live in its memory.
-- ---------------------------------------------------------------------------
create table if not exists public.otp_codes (
  email      text primary key,
  code_hash  text        not null,
  expires_at timestamptz not null,
  attempts   integer     not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.college_requests (
  id             uuid primary key default gen_random_uuid(),
  college_name   text        not null,
  college_domain text        not null,
  example_email  text        not null,
  notes          text        not null default '',
  status         text        not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_reply    text        not null default '',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index if not exists college_requests_domain_idx on public.college_requests (college_domain, status);

-- No policies on purpose: only the server, with its service key, may read these
alter table public.otp_codes        enable row level security;
alter table public.college_requests enable row level security;
