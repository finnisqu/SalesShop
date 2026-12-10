-- Add a separate Project Actions list per Deal. Existing CRM rows and policies are unchanged.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';

create table public.deal_project_action_lists (
  organization_id uuid not null,
  deal_id text not null,
  revision uuid not null,
  document jsonb not null check (
    case when jsonb_typeof(document) = 'object'
          and document->'version' = '1'::jsonb
          and jsonb_typeof(document->'rows') = 'array'
      then document - 'version' - 'rows' = '{}'::jsonb
        and jsonb_array_length(document->'rows') <= 150
        and octet_length(document::text) <= 475000
      else false
    end
  ),
  primary key (organization_id, deal_id),
  foreign key (organization_id, deal_id)
    references public.projects (organization_id, id) on delete cascade
);

alter table public.deal_project_action_lists enable row level security;
revoke all on public.deal_project_action_lists from public, anon, authenticated;
grant select, insert on public.deal_project_action_lists to authenticated;
grant update (revision, document) on public.deal_project_action_lists to authenticated;

-- The existence subquery runs as the caller, using the Deal's own SELECT
-- policy. A future tightening of Deal visibility must also restrict this list.
create policy deal_project_actions_read on public.deal_project_action_lists
  for select to authenticated using (exists (
    select 1 from public.projects p where p.organization_id = deal_project_action_lists.organization_id
      and p.id = deal_project_action_lists.deal_id
  ));
create policy deal_project_actions_insert on public.deal_project_action_lists
  for insert to authenticated with check (
    private.can_edit_org_area(organization_id, 'crm') and exists (
      select 1 from public.projects p where p.organization_id = deal_project_action_lists.organization_id
        and p.id = deal_project_action_lists.deal_id
    )
  );
create policy deal_project_actions_update on public.deal_project_action_lists
  for update to authenticated using (
    private.can_edit_org_area(organization_id, 'crm') and exists (
      select 1 from public.projects p where p.organization_id = deal_project_action_lists.organization_id
        and p.id = deal_project_action_lists.deal_id
    )
  ) with check (
    private.can_edit_org_area(organization_id, 'crm') and exists (
      select 1 from public.projects p where p.organization_id = deal_project_action_lists.organization_id
        and p.id = deal_project_action_lists.deal_id
    )
  );

comment on table public.deal_project_action_lists is
  'One internal milestone checklist per Deal; inherits Deal visibility and CRM editor permissions. Not a public quote or payment record.';

notify pgrst, 'reload schema';
commit;
