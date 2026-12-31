-- Run once in the Supabase SQL editor, BEFORE the new version of the site goes live.
-- Running it again changes nothing.

-- ---------------------------------------------------------------------------
-- Quick Picks: small, urgent tasks that the first student to tap takes, without bids.
-- They are ordinary paid tasks with a mark, so chat, payment and reviews work the same.
-- ---------------------------------------------------------------------------
alter table public.listings add column if not exists is_quick boolean not null default false;
create index if not exists listings_quick_idx on public.listings (college_id, status, deadline) where is_quick;

-- ---------------------------------------------------------------------------
-- Premium: boosted posts, urgent quick tasks and the 30-day pass
-- ---------------------------------------------------------------------------
alter table public.listings add column if not exists boosted_until timestamptz;
create index if not exists listings_boosted_idx on public.listings (college_id, boosted_until desc) where boosted_until is not null;
alter table public.users add column if not exists premium_until timestamptz;
alter table public.user_profiles add column if not exists cover text not null default '';
alter table public.user_profiles add column if not exists alert_words text[] not null default '{}';

create table if not exists public.purchases (
  id          uuid primary key default gen_random_uuid(),
  -- Records of money stay after an account or a post is deleted
  user_id     uuid references public.users(id)    on delete set null,
  listing_id  uuid references public.listings(id) on delete set null,
  product     text not null check (product in ('boost', 'urgent', 'pass')),
  -- 0 when it was part of a pass
  amount      integer not null check (amount >= 0),
  title       text not null default '',
  order_id    text unique,
  status      text not null default 'created'
                check (status in ('created', 'expired', 'paid', 'refunding', 'refunded')),
  applied     boolean not null default false,
  note        text not null default '',
  paid_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists purchases_user_idx    on public.purchases (user_id, created_at desc);
create index if not exists purchases_listing_idx on public.purchases (listing_id);

-- One row per visitor, so the table cannot grow with every visit
create table if not exists public.profile_views (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  viewer_id  uuid not null references public.users(id) on delete cascade,
  seen_at    timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, viewer_id)
);

-- ---------------------------------------------------------------------------
-- Phone notifications: one row per browser that said yes
-- ---------------------------------------------------------------------------
create table if not exists public.push_devices (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  college_id uuid references public.colleges(id) on delete set null,
  endpoint   text not null unique,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_devices_user_idx    on public.push_devices (user_id);
create index if not exists push_devices_college_idx on public.push_devices (college_id);

-- The key pair the site signs notifications with. The server makes it by itself.
create table if not exists public.server_keys (
  name       text primary key,
  value      jsonb not null,
  created_at timestamptz not null default now()
);

-- Only the server may read these
alter table public.purchases     enable row level security;
alter table public.profile_views enable row level security;
alter table public.push_devices  enable row level security;
alter table public.server_keys   enable row level security;

-- ---------------------------------------------------------------------------
-- Students pay each other directly, so the tables for held payments are not used any more.
-- They are removed only if they are empty.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  used boolean;
begin
  foreach t in array array['payments', 'payout_accounts'] loop
    if to_regclass('public.' || t) is not null then
      execute format('select exists (select 1 from public.%I)', t) into used;
      if not used then
        execute format('drop table public.%I', t);
      end if;
    end if;
  end loop;
end;
$$;

-- Lets the API see the new tables and columns straight away
notify pgrst, 'reload schema';
