// Disposable Postgres fixture. Never import this from the application.
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const source='cad-drawing:10000000-0000-4000-8000-000000000001';
const copy='cad-drawing:10000000-0000-4000-8000-000000000002';
const snapshot = {drawingId:source,revision:7,unsupportedCount:0,tops:[
  {layoutId:'cad-layout:kitchen',areaId:'cad-area:worktop',pieceIds:['cad-piece:left','cad-piece:right'],
    lengthIn:81.997,widthIn:25.5,count:2,seams:[{kind:'cut',axis:'x',offsetIn:36.125}]}
]};
const schema = `
  create role qc_cad_reader nologin;
  create role qc_browser nologin;
  create schema qc_cad;
  revoke all on schema qc_cad from public;
  create table qc_cad.quotes (
    org text, id text, owner_id text, state text not null, version bigint not null,
    total_cents bigint not null, issued_pdf_text text not null, private_note text not null,
    primary key(org,id)
  );
  create table qc_cad.editors (
    org text, actor text, active boolean not null, can_edit_quotes boolean not null,
    primary key(org,actor)
  );
  create table qc_cad.links (
    org text, quote_id text, linked_owner text not null, drawing_id text not null,
    revision bigint not null check(revision >= 0),
    source_scope text not null check(source_scope in ('cad-main','cad-dev')),
    invalidated boolean not null default false,
    baseline jsonb not null,
    row_keys jsonb not null,
    primary key(org,quote_id),
    foreign key(org,quote_id) references qc_cad.quotes(org,id) on delete cascade
  );
  alter table qc_cad.links enable row level security;
  alter table qc_cad.links force row level security;
  grant usage on schema qc_cad to qc_cad_reader;
  grant select on qc_cad.links to qc_cad_reader;
  grant select (org,id,owner_id,state,version) on qc_cad.quotes to qc_cad_reader;
  grant select on qc_cad.editors to qc_cad_reader;
  create policy own_current_draft on qc_cad.links
  for select to qc_cad_reader using (
    not invalidated and linked_owner = nullif(current_setting('qc.actor',true),'') and
    org = nullif(current_setting('qc.org',true),'') and
    exists(select 1 from qc_cad.quotes q join qc_cad.editors m
      on m.org=q.org and m.actor=q.owner_id
      where q.org=links.org and q.id=links.quote_id and q.owner_id=links.linked_owner
        and q.state='draft' and m.active and m.can_edit_quotes)
  );
  -- Fixture write is privileged owner activity; the preview reader never calls this.
  create function qc_cad.invalidate_reassigned_link() returns trigger
  language plpgsql security invoker set search_path='' as $fn$
  begin
    update qc_cad.links set invalidated=true where org=new.org and quote_id=new.id;
    return new;
  end
  $fn$;
  revoke all on function qc_cad.invalidate_reassigned_link() from public;
  create trigger invalidate_reassigned_link after update of owner_id on qc_cad.quotes
  for each row when (old.owner_id is distinct from new.owner_id)
  execute function qc_cad.invalidate_reassigned_link();
  insert into qc_cad.editors values
    ('org-a','owner-a',true,true),('org-a','admin-a',true,true),
    ('org-a','expired-a',false,true),('org-a','viewer-a',true,false),
    ('org-b','owner-a',true,true);
  insert into qc_cad.quotes values
    ('org-a','draft-1','owner-a','draft',12,24200,'draft','canary:private-notes'),
    ('org-a','issued-1','owner-a','issued',20,42000,'canary:frozen-pdf','canary:private-notes'),
    ('org-a','draft-expired','expired-a','draft',4,10,'draft','private'),
    ('org-a','draft-viewer','viewer-a','draft',4,10,'draft','private'),
    ('org-a','old-unlinked','owner-a','draft',4,10,'draft','private'),
    ('org-b','draft-1','owner-a','draft',12,22,'draft','canary:other-org');
`;

function runChildren(){
  return mkdtemp(join(tmpdir(),'sales-cad-link-')).then(async db=>{
    try{
      for(const phase of ['seed','verify','reopen']){
        const result=spawnSync(process.execPath,[fileURLToPath(import.meta.url),phase,db],{stdio:'inherit',env:process.env});
        if(result.error)throw result.error;
        assert.equal(result.status,0,`fixture phase ${phase} failed`);
      }
    }finally{await rm(db,{recursive:true,force:true});}
  });
}

async function runPhase(phase,path){
  // Use an explicitly installed locked dev-tool dependency; never looks up a URL.
  assert.ok(process.env.CAD_PGLITE_ENTRY,'Set CAD_PGLITE_ENTRY to the local @electric-sql/pglite package entry.');
  const {PGlite}=createRequire(import.meta.url)(process.env.CAD_PGLITE_ENTRY);
  const db=new PGlite(path);
  const seedLink=async(id,owner='owner-a',value=snapshot,org='org-a')=>db.query(
    `insert into qc_cad.links
    (org,quote_id,linked_owner,drawing_id,revision,source_scope,baseline,row_keys)
    values ($1,$2,$3,$4,$5,'cad-main',$6::jsonb,$7::jsonb)`,
    [org,id,owner,value.drawingId,value.revision,JSON.stringify(value.tops),JSON.stringify(['fixture-row-id'])]
  );
  const read=({actor='owner-a',org='org-a',id='draft-1',drawing=source,scope='cad-main',version=12}={})=>db.transaction(async tx=>{
    await tx.exec('set local role qc_cad_reader; set transaction read only');
    // These claims are fed by this test harness only, not a production auth implementation.
    await tx.query("select set_config('qc.actor',$1,true), set_config('qc.org',$2,true)",[actor,org]);
    return (await tx.query(`
      select l.drawing_id, l.revision::int, l.baseline, l.row_keys
      from qc_cad.links l join qc_cad.quotes q on q.org=l.org and q.id=l.quote_id
      where l.org=$1 and l.quote_id=$2 and l.drawing_id=$3 and q.version=$4 and l.source_scope=$5
    `,[org,id,drawing,version,scope])).rows;
  });
  try{
    if(phase==='seed'){
      await db.exec(schema);
      await seedLink('draft-1');
      await seedLink('issued-1');
      await seedLink('draft-expired','expired-a');
      await seedLink('draft-viewer','viewer-a');
      await seedLink('draft-1','owner-a',{...snapshot,drawingId:copy},'org-b');
      console.log('Seeded isolated synthetic fixtures; closed first database process.');
      return;
    }
    if(phase==='verify'){
      const rows=await read();
      assert.deepEqual(rows,[{drawing_id:source,revision:7,baseline:snapshot.tops,row_keys:['fixture-row-id']}]);
      assert.deepEqual(await read({actor:'admin-a'}),[]);
      assert.deepEqual(await read({actor:''}),[]);
      assert.deepEqual(await read({org:'org-b'}),[]);
      assert.deepEqual(await read({drawing:copy}),[]);
      assert.deepEqual(await read({scope:'cad-dev'}),[]);
      assert.deepEqual(await read({version:11}),[]);
      assert.deepEqual(await read({id:'issued-1',version:20}),[]);
      assert.deepEqual(await read({id:'draft-expired',actor:'expired-a',version:4}),[]);
      assert.deepEqual(await read({id:'draft-viewer',actor:'viewer-a',version:4}),[]);
      assert.deepEqual(await read({id:'old-unlinked',version:4}),[]);
      assert.deepEqual(await read({org:'org-b',drawing:copy}),[{...rows[0],drawing_id:copy}]);
      await assert.rejects(db.transaction(async tx=>{
        await tx.exec('set local role qc_browser');
        await tx.query('select * from qc_cad.links');
      }),/permission denied/);
      await assert.rejects(db.transaction(async tx=>{
        await tx.exec('set local role qc_cad_reader');
        await tx.query('select total_cents, issued_pdf_text, private_note from qc_cad.quotes');
      }),/permission denied/);
      await assert.rejects(db.transaction(async tx=>{
        await tx.exec('set local role qc_cad_reader');
        await tx.query('update qc_cad.links set revision=999');
      }),/permission denied/);
      await assert.rejects(seedLink('draft-1','owner-a',{...snapshot,drawingId:copy}),/duplicate key/);
      // Model a genuine quote change between selection and preview, then reassignment.
      await db.exec("update qc_cad.quotes set version=13 where org='org-a' and id='draft-1'");
      assert.deepEqual(await read(),[]);
      assert.deepEqual(await read({version:13}),rows);
      await db.exec("update qc_cad.quotes set owner_id='admin-a' where org='org-a' and id='draft-1'");
      assert.deepEqual(await read({version:13}),[]);
      assert.deepEqual(await read({actor:'admin-a',version:13}),[]);
      // Returning ownership to the original person must not resurrect the old link.
      await db.exec("update qc_cad.quotes set owner_id='owner-a' where org='org-a' and id='draft-1'");
      assert.deepEqual(await read({version:13}),[]);
      console.log('Verified reload, exact measurements, scoped read, copy separation, stale rejection, viewer/expired/admin denial, ownership reassignment, and quote-data isolation.');
      return;
    }
    assert.equal(phase,'reopen');
    assert.deepEqual(await read({version:13}),[]);
    assert.deepEqual(await read({id:'issued-1',version:20}),[]);
    assert.deepEqual((await db.query("select total_cents::int,issued_pdf_text from qc_cad.quotes where org='org-a' and id='issued-1'")).rows,[{total_cents:42000,issued_pdf_text:'canary:frozen-pdf'}]);
    assert.deepEqual((await db.query("select revision::int,baseline from qc_cad.links where org='org-a' and quote_id='draft-1'")).rows,[{revision:7,baseline:snapshot.tops}]);
    console.log('Verified reassignment persisted and issued total/PDF and baseline stayed unchanged.');
  }finally{await db.close();}
}

if(process.argv.length===2){await runChildren();}
else{await runPhase(process.argv[2],process.argv[3]);}
