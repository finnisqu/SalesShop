import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {useDealPeopleStore} from './dealPeopleStore';

type Row={deal_id:string;person_id:string;role:string|null;created_at:string};
const fixture=vi.hoisted(()=>({
 rows:new Map<string,Row[]>(),
 requests:[] as URL[],
 cap:500,
 rejectOffset:-1,
 duplicateOffset:-1,
 pause:null as null|{offset:number;wait:Promise<void>},
 postPause:null as null|Promise<void>,
}));
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{
 status,headers:{'Content-Type':'application/json'},
});
// Exercise actual supabase-js/PostgREST request construction with an in-memory
// fetch implementation. No live project, credential or network is used.
vi.mock('../lib/supabase',async()=>{
 const {createClient}=await import('@supabase/supabase-js');
 return {supabase:createClient('https://deal-links-test.invalid','fixture-publishable-key',{
  auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false},
  global:{fetch:async(input,init)=>{
   const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url);
   if(!url.pathname.endsWith('/rest/v1/deal_people'))throw new Error('Unexpected request: '+url.pathname);
   if(init?.method==='POST'){
    if(fixture.postPause)await fixture.postPause;
    return json({created_at:'2026-11-30T12:00:00Z'},201);
   }
   fixture.requests.push(url);
   const org=url.searchParams.get('organization_id')?.slice(3)??'';
   const offset=Number(url.searchParams.get('offset')??'0');
   if(fixture.pause?.offset===offset)await fixture.pause.wait;
   if(offset===fixture.rejectOffset)return json({code:'42501',message:'Page unavailable'},403);
   const sorted=fixture.rows.get(org)??[];
   const start=offset===fixture.duplicateOffset?0:offset;
   const limit=Math.min(fixture.cap,Number(url.searchParams.get('limit')??fixture.cap));
   return json(sorted.slice(start,start+limit));
  }},
 })};
});

const rows=(n:number,deal='deal'):Row[]=>Array.from({length:n},(_,i)=>({
 deal_id:deal,person_id:'person-'+String(i).padStart(5,'0'),role:i===0?' Estimator ':null,
 created_at:'2026-11-30T12:00:00Z', // imported links commonly share timestamps
}));
function deferred(){
 let release!:()=>void;
 const wait=new Promise<void>(resolve=>{release=resolve;});
 return {wait,release};
}
const store=()=>useDealPeopleStore.getState();
beforeEach(async()=>{
 await store().load(null);
 fixture.rows.clear();fixture.requests.length=0;fixture.cap=500;
 fixture.rejectOffset=-1;fixture.duplicateOffset=-1;fixture.pause=null;fixture.postPause=null;
});
afterEach(()=>store().load(null));

describe('shared Deal–Person cloud reads',()=>{
 it.each([500,200])('does not drop older links or stop at a server cap of %i',async cap=>{
  fixture.cap=cap;
  fixture.rows.set('a',rows(1203));
  fixture.rows.set('b',rows(3,'other'));
  await store().load('org:a');
  expect(store().loaded).toBe(true);
  expect(store().links).toHaveLength(1203);
  expect(store().links[0].role).toBe('Estimator');
  expect(store().links.at(-1)?.personId).toBe('person-01202');
  expect(fixture.requests.every(url=>
   url.searchParams.get('organization_id')==='eq.a'&&
   url.searchParams.get('order')==='created_at.asc,deal_id.asc,person_id.asc'
  )).toBe(true);
  const offsets=fixture.requests.map(url=>Number(url.searchParams.get('offset')));
  expect(offsets).toEqual([...Array.from({length:Math.ceil(1203/cap)},(_,i)=>i*cap),1203]);
 });
 it('shares a single in-flight read and waits for all pages',async()=>{
  fixture.rows.set('a',rows(503));
  const gate=deferred();fixture.pause={offset:0,wait:gate.wait};
  const first=store().load('org:a'),second=store().load('org:a',true);
  expect(second).toBe(first);
  expect(store()).toMatchObject({loaded:false,loading:true,links:[]});
  gate.release();await second;
  expect(store()).toMatchObject({loaded:true,loading:false,error:null});
  expect(store().links).toHaveLength(503);
  expect(fixture.requests).toHaveLength(3);
 });
 it('never claims partial success; reports page errors and can retry',async()=>{
  fixture.rows.set('a',rows(503));fixture.rejectOffset=500;
  await store().load('org:a');
  expect(store()).toMatchObject({loaded:false,loading:false,error:'Page unavailable',links:[]});
  fixture.rejectOffset=-1;
  await store().load('org:a',true);
  expect(store().loaded).toBe(true);
  expect(store().links).toHaveLength(503);
 });
 it('reports a changed page instead of duplicating imported relationships',async()=>{
  fixture.rows.set('a',rows(503));fixture.duplicateOffset=500;
  await store().load('org:a');
  expect(store()).toMatchObject({loaded:false,loading:false,links:[]});
  expect(store().error).toMatch(/changed during loading/);
 });
 it('ignores a late page from a former workspace and stops requesting it',async()=>{
  fixture.rows.set('a',rows(503));
  fixture.rows.set('b',rows(2,'other'));
  const gate=deferred();fixture.pause={offset:0,wait:gate.wait};
  const former=store().load('org:a');
  await vi.waitFor(()=>expect(fixture.requests).toHaveLength(1));
  fixture.pause=null;
  await store().load('org:b');
  gate.release();await former;
  expect(store()).toMatchObject({scope:'org:b',loaded:true,error:null});
  expect(store().links.map(row=>row.dealId)).toEqual(['other','other']);
  expect(fixture.requests.filter(url=>url.searchParams.get('organization_id')==='eq.a')).toHaveLength(1);
 });
 it('does not apply an old mutation to a reloaded workspace of the same ID',async()=>{
  fixture.rows.set('a',rows(1));
  await store().load('org:a');
  const gate=deferred();fixture.postPause=gate.wait;
  const pending=store().add('deal','new-person');
  const outcome=expect(pending).rejects.toThrow(/changed while saving/);
  await store().load(null);
  await store().load('org:a');
  gate.release();await outcome;
  expect(store().links).toHaveLength(1);
 });
});
