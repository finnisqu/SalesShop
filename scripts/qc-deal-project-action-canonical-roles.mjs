// Disposable PostgreSQL only. Loads the exact checked-in SalesShop permission
// helpers and checklist SQL; JWT subjects come from the test harness, not Auth.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const text=path=>readFile(new URL(path,import.meta.url),'utf8');
function definition(source,name) {
  const start=source.indexOf('create or replace function '+name+'(');
  assert.notEqual(start,-1);
  const open=source.indexOf('$$',start);
  const close=source.indexOf('$$;',open+2);
  assert.ok(open>start && close>open);
  return source.slice(start,close+3);
}
const [members,areas,checklists]=await Promise.all([
  text('../supabase/migrations/20261005_harden_security_definer_surface.sql'),
  text('../supabase/migrations/20261008_industry_member_departments.sql'),
  text('../supabase/migrations/20261210183738_deal_project_action_lists.sql'),
]);
const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const primary=id(1), secondary=id(2), owner=id(11), viewer=id(12),
  manager=id(13), estimator=id(14), outsider=id(15), admin=id(16), both=id(17);
const deal='example-deal';
const doc=JSON.stringify({version:1,rows:[{
  id:id(800),group:'phase',groupName:'Example phase',title:'Order material',
  dueDate:'2027-04-16',notes:'Staging example only',completed:false,
}]});
const select=(org=primary)=>db.query(
  'select revision, document from public.deal_project_action_lists where organization_id=$1 and deal_id=$2',[org,deal]);
const insert=(org=primary,project=deal,version=id(50))=>db.query(
  'insert into public.deal_project_action_lists(organization_id,deal_id,revision,document) values ($1,$2,$3,$4::jsonb) returning revision',
  [org,project,version,doc]);
const update=(previous,next,org=primary)=>db.query(
  'update public.deal_project_action_lists set revision=$1, document=$2::jsonb where organization_id=$3 and deal_id=$4 and revision=$5 returning revision',
  [next,doc,org,deal,previous]);
async function session(user) {
  await db.exec('reset role');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user??'']);
  await db.exec(user?'set role authenticated':'set role anon');
}
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create schema private;
    grant usage on schema auth, private to authenticated;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create table public.organization_members (
      organization_id uuid, user_id uuid, role text, job_function text,
      primary key(organization_id,user_id)
    );
    create table public.projects (organization_id uuid,id text,primary key(organization_id,id));
    alter table public.projects enable row level security;
    grant select on public.projects to authenticated;
  `);
  await db.exec(definition(members,'private.is_org_member'));
  await db.exec(definition(areas,'private.can_edit_org_area'));
  await db.exec(`
    revoke all on function private.is_org_member(uuid), private.can_edit_org_area(uuid,text) from public;
    grant execute on function private.is_org_member(uuid), private.can_edit_org_area(uuid,text) to authenticated;
    create policy projects_read_org on public.projects for select to authenticated
      using (private.is_org_member(organization_id));
    insert into public.projects values ('${primary}','${deal}'), ('${secondary}','${deal}');
    insert into public.organization_members values
      ('${primary}','${owner}','owner','general'),
      ('${primary}','${viewer}','viewer','general'),
      ('${primary}','${manager}','member','project_manager'),
      ('${primary}','${estimator}','member','estimator'),
      ('${primary}','${admin}','admin','general'),
      ('${secondary}','${outsider}','owner','general'),
      ('${primary}','${both}','viewer','general'),
      ('${secondary}','${both}','member','salesperson');
  `);
  await db.exec(checklists);
  await session(owner);
  assert.equal((await insert()).rows[0].revision,id(50));
  await assert.rejects(insert(secondary),/row-level security/);
  await assert.rejects(insert(primary,'missing-deal'),/row-level security/);
  assert.deepEqual((await select()).rows[0].document,JSON.parse(doc));
  for (const person of [viewer,estimator]) {
    await session(person);
    assert.equal((await select()).rows.length,1);
    assert.equal((await update(id(50),id(51))).rows.length,0);
    await assert.rejects(insert(),/row-level security/);
  }
  await session(manager);
  assert.equal((await update(id(50),id(51))).rows[0].revision,id(51));
  await session(admin);
  assert.equal((await update(id(50),id(52))).rows.length,0);
  assert.equal((await update(id(51),id(52))).rows[0].revision,id(52));
  await session(outsider);
  assert.equal((await select()).rows.length,0);
  assert.equal((await insert(secondary)).rows[0].revision,id(50));
  await session(both);
  assert.equal((await update(id(52),id(53))).rows.length,0);
  assert.equal((await update(id(50),id(53),secondary)).rows[0].revision,id(53));
  await db.exec('reset role');
  await db.query('delete from public.organization_members where organization_id=$1 and user_id=$2',
    [primary,manager]);
  await session(manager); // same claimed subject, but the active membership has been revoked.
  assert.equal((await select()).rows.length,0);
  assert.equal((await update(id(52),id(54))).rows.length,0);
  await session(null);
  await assert.rejects(select(),/permission denied/);
  console.log('Canonical SalesShop helpers passed: owner/admin/project manager, read-only viewer/estimator, outsider/org isolation, stale edit, membership revocation, and anonymous denial.');
} finally {await db.close();}
