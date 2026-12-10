// Run against disposable, in-memory PostgreSQL only. The fixture mirrors
// upstream Deal visibility and can_edit_org_area permissions; it does not
// claim to exercise the actual provisioned tenant's JWT membership.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const db=new PGlite();
const org='10000000-0000-0000-0000-000000000000';
const other='20000000-0000-0000-0000-000000000000';
const old='10000000-0000-0000-0000-000000000001';
const fresh='20000000-0000-0000-0000-000000000001';
const deal='same-deal-id';
const doc=JSON.stringify({version:1,rows:[]});
try{
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema private;
    create table public.projects (organization_id uuid, id text, primary key(organization_id,id));
    insert into public.projects values ('${org}','${deal}'),('${other}','${deal}'),('${org}','hidden');
    alter table public.projects enable row level security;
    grant select on public.projects to authenticated;
    create policy projects_fixture_select on public.projects for select to authenticated using (
      organization_id::text = current_setting('fixture.org',true) and id <> 'hidden'
    );
    create function private.can_edit_org_area(uuid,text) returns boolean language sql stable as
      $$select $1::text = current_setting('fixture.org',true) and $2 = 'crm'
            and current_setting('fixture.role',true) = 'editor'$$;
    grant usage on schema private to authenticated;
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261210183738_deal_project_action_lists.sql',import.meta.url),'utf8'));
  const enter=async (orgId,role)=>{
    await db.exec('reset role;');
    await db.query("select set_config('fixture.org',$1,false),set_config('fixture.role',$2,false)",[orgId,role]);
    await db.exec('set role authenticated;');
  };
  const insert=(orgId,id)=>db.query(
    'insert into public.deal_project_action_lists values ($1,$2,$3,$4::jsonb) returning revision',
    [orgId,id,old,doc]);
  const read=()=>db.query('select organization_id,deal_id,revision from public.deal_project_action_lists');
  await enter(org,'editor');
  assert.equal((await insert(org,deal)).rows[0].revision,old);
  await assert.rejects(insert(other,deal),/row-level security/);
  await assert.rejects(insert(org,'hidden'),/row-level security/);
  await assert.rejects(insert(org,'missing'),/row-level security/);
  await enter(other,'editor');
  assert.equal((await read()).rows.length,0);
  assert.equal((await insert(other,deal)).rows.length,1);
  assert.equal((await read()).rows[0].organization_id,other);
  await enter(org,'viewer');
  assert.equal((await read()).rows[0].organization_id,org);
  assert.equal((await db.query(
    'update public.deal_project_action_lists set revision=$1 where deal_id=$2 returning revision',[fresh,deal]
  )).rows.length,0);
  await assert.rejects(insert(org,deal),/row-level security/);
  await enter(org,'editor');
  await assert.rejects(db.query('update public.deal_project_action_lists set deal_id=$1',[deal]),/permission denied/);
  await assert.rejects(db.query('delete from public.deal_project_action_lists'),/permission denied/);
  await assert.rejects(db.query("update public.deal_project_action_lists set document='{}'::jsonb"),/check constraint/);
  const change=(from,to)=>db.query(
    'update public.deal_project_action_lists set revision=$1 where organization_id=$2 and deal_id=$3 and revision=$4 returning revision',
    [to,org,deal,from]);
  assert.equal((await change(old,fresh)).rows.length,1);
  assert.equal((await change(old,old)).rows.length,0);
  await db.exec('reset role; set role anon;');
  await assert.rejects(read(),/permission denied/);
  console.log('Passed: Do not expose to anonymous or other orgs; enforce Deal visibility and CRM editor only; reject stale revisions, invalid documents, rekey and delete.');
} finally {await db.close();}
