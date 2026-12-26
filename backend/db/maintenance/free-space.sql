-- ---------------------------------------------------------------------------
-- Freeing space on the Supabase free tier
--
-- Take a backup first: deleted rows cannot be brought back.
-- Step 1 only reads. Look at its results before running anything in step 2.
-- ---------------------------------------------------------------------------

-- 1a. Every table, largest first
select relname as table_name,
       pg_size_pretty(pg_total_relation_size(relid)) as size,
       n_live_tup as approx_rows
from pg_catalog.pg_statio_user_tables
join pg_catalog.pg_stat_user_tables using (relid, relname, schemaname)
where schemaname = 'public'
order by pg_total_relation_size(relid) desc;

-- 1b. Tables SkillBridge does not use. Check what is in them before dropping any
select tablename
from pg_tables
where schemaname = 'public'
  and tablename not in (
    'users', 'colleges', 'college_requests', 'listings', 'bids', 'exchanges', 'reviews', 'messages',
    'team_applications', 'admin_actions', 'reports', 'support_tickets', 'support_messages',
    'saved_listings', 'user_profiles', 'announcements', 'staff_roles', 'audit_logs', 'otp_codes'
  );

-- 1c. Pictures are stored inside rows, so they are usually what fills the space
select 'post pictures' as what, count(*) filter (where image_url <> '') as items,
       pg_size_pretty(coalesce(sum(length(image_url)), 0)) as size from public.listings
union all
select 'profile photos', count(*) filter (where avatar_url <> ''),
       pg_size_pretty(coalesce(sum(length(avatar_url)), 0)) from public.users
union all
select 'chat messages with pictures', count(*) filter (where content like '%[IMG]%'),
       pg_size_pretty(coalesce(sum(length(content)) filter (where content like '%[IMG]%'), 0)) from public.messages;

-- ---------------------------------------------------------------------------
-- 2. Clean-up. Remove the "--" from a statement to use it, one at a time.
-- ---------------------------------------------------------------------------

-- Pictures on posts that were cancelled or finished over 90 days ago (the posts stay)
-- update public.listings set image_url = ''
--   where status in ('completed', 'cancelled', 'closed') and updated_at < now() - interval '90 days';

-- Resolved support tickets over 90 days old, with their messages
-- delete from public.support_tickets
--   where status in ('resolved', 'closed') and updated_at < now() - interval '90 days';

-- Activity log entries over 180 days old
-- delete from public.audit_logs where created_at < now() - interval '180 days';

-- Sign-up and reset codes that were never used
-- delete from public.otp_codes where expires_at < now();

-- A table from step 1b that you are sure nobody needs
-- drop table public.table_name_here;
