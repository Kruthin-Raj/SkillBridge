-- Run once in the Supabase SQL editor. Running it again changes nothing.

-- ---------------------------------------------------------------------------
-- Online payments through Cashfree
-- No PAN, ID or bank number is stored here: those go straight to Cashfree.
-- ---------------------------------------------------------------------------
create table if not exists public.payout_accounts (
  user_id     uuid primary key references public.users (id) on delete cascade,
  vendor_id   text        not null unique,
  status      text        not null default '',
  destination text        not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- A payment outlives its post and its students, because it is a money record
create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  listing_id     uuid references public.listings (id) on delete set null,
  listing_title  text          not null default '',
  bid_id         uuid,
  payer_id       uuid references public.users (id) on delete set null,
  payee_id       uuid references public.users (id) on delete set null,
  vendor_id      text          not null,
  order_id       text          not null unique,
  amount         numeric(10,2) not null check (amount > 0),
  fee            numeric(10,2) not null default 0,
  total          numeric(10,2) not null,
  status         text          not null default 'created' check (status in
    ('created', 'expired', 'held', 'disputed', 'releasing', 'released', 'refunding', 'refunded')),
  status_at      timestamptz   not null default now(),
  paid_at        timestamptz,
  hold_until     timestamptz,
  hold_confirmed boolean       not null default false,
  refund_attempt integer       not null default 1,
  dispute_reason text          not null default '',
  disputed_by    uuid,
  note           text          not null default '',
  created_at     timestamptz   not null default now(),
  updated_at     timestamptz   not null default now()
);

create index if not exists payments_listing_idx on public.payments (listing_id);
create index if not exists payments_payer_idx   on public.payments (payer_id);
create index if not exists payments_payee_idx   on public.payments (payee_id);

-- A task can only be paid once, even if two payments arrive at the same moment
create unique index if not exists payments_one_live_idx on public.payments (listing_id)
  where status in ('held', 'disputed', 'releasing', 'released');

-- No policies on purpose: only the server, with its service key, may read these
alter table public.payout_accounts enable row level security;
alter table public.payments        enable row level security;
