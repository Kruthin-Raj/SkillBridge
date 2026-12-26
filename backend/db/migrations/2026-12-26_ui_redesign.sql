-- ---------------------------------------------------------------------------
-- UI redesign: saved posts, richer profiles, announcements, staff, activity log
--
-- Run once in the Supabase SQL editor. Safe to run again.
-- Until it has run the app still works, but this data is kept in server memory
-- and is lost when the server restarts.
-- ---------------------------------------------------------------------------

create table if not exists public.saved_listings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id)    on delete cascade,
  listing_id uuid not null references public.listings(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, listing_id)
);

create table if not exists public.user_profiles (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references public.users(id) on delete cascade,
  headline        text    not null default '',
  department      text    not null default '',
  study_year      text    not null default '',
  links           jsonb   not null default '[]',
  portfolio       jsonb   not null default '[]',
  show_in_search  boolean not null default true,
  show_department boolean not null default true,
  muted_types     text[]  not null default '{}',
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  body       text not null default '',
  link_url   text not null default '',
  tone       text not null default 'info' check (tone in ('info', 'event', 'alert')),
  starts_at  timestamptz,
  ends_at    timestamptz,
  is_active  boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.staff_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.users(id) on delete cascade,
  role       text not null check (role in ('moderator', 'support', 'editor')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id          uuid primary key default gen_random_uuid(),
  actor_id    uuid references public.users(id) on delete set null,
  actor_email text not null default '',
  action      text not null,
  target      text not null default '',
  detail      text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

-- The API uses the service-role key. RLS with no policies keeps everyone else out.
alter table public.saved_listings enable row level security;
alter table public.user_profiles  enable row level security;
alter table public.announcements  enable row level security;
alter table public.staff_roles    enable row level security;
alter table public.audit_logs     enable row level security;

do $$
declare t text;
begin
  foreach t in array array['user_profiles', 'announcements', 'staff_roles'] loop
    execute format('drop trigger if exists touch_%1$s on public.%1$I', t);
    execute format(
      'create trigger touch_%1$s before update on public.%1$I
         for each row execute function public.touch_updated_at()', t);
  end loop;
end;
$$;

-- Team posts have a deadline in the app, but the original rule did not allow one.
alter table public.listings drop constraint if exists listings_mode_fields;
alter table public.listings add constraint listings_mode_fields check (
  (mode = 'freelance' and budget is not null and deadline is not null
    and skill_offered is null and skill_wanted is null and people_required is null)
  or
  (mode = 'exchange' and skill_offered is not null and skill_wanted is not null
    and budget is null and deadline is null and people_required is null)
  or
  (mode = 'team' and people_required is not null
    and skill_offered is null and skill_wanted is null and budget is null)
) not valid;

-- ---------------------------------------------------------------------------
-- Students and posts only show inside their own college, so older rows need one.
-- Links accounts by their email domain, and each post to its owner's college or campus.
-- ---------------------------------------------------------------------------
update public.users u
set college_id = c.id
from public.colleges c
where u.college_id is null
  and c.domain = lower(split_part(u.email, '@', 2));

update public.listings l
set college_id = u.college_id
from public.users u
where l.owner_id = u.id
  and u.college_id is not null
  and l.college_id is distinct from u.college_id;
