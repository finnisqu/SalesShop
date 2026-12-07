-- Optional organization-shared contact details. No backfill, no new policies,
-- no changes to Person contacts, ownership, or existing company rows.
begin;
alter table public.companies
  add column if not exists email text,
  add column if not exists phone text;
commit;
