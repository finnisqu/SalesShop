import {describe,expect,it,vi} from 'vitest';
import {roles,readStagingConfig,withStagingClients} from './staging-fixtures.mjs';
import {readPrivilegedConfig,checkPrivilegedReads} from './staging-privileged-reads.mjs';
const ref='abcdefghijklmnopqrst';
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const env=()=>({
 STAGING_RELEASE_ACK:'disposable-auth-fixtures',STAGING_PROJECT_REF:ref,
 STAGING_SUPABASE_URL:'https://'+ref+'.supabase.co',
 STAGING_SUPABASE_ANON_KEY:'sb_publishable_fake-test-key',
 STAGING_ORG_ID:uuid(1),STAGING_OUTSIDER_ORG_ID:uuid(4),STAGING_INVITE_TOKEN:'a'.repeat(64),
 STAGING_INVITE_ID:uuid(2),STAGING_TRANSFER_REQUEST_ID:uuid(3),
 ...Object.fromEntries(roles.flatMap(role=>[
  ['STAGING_'+role.toUpperCase()+'_EMAIL',role+'@invalid.example'],
  ['STAGING_'+role.toUpperCase()+'_PASSWORD','test-only-password'],
 ])),
});
const jwt=(payload)=>['e30',Buffer.from(JSON.stringify(payload)).toString('base64url'),'syntheticsignature'].join('.');

describe('Staging safety: preflight performs no API calls',()=>{
 it('accepts only an explicitly named disposable project with six distinct accounts',()=>{
  expect(readStagingConfig(env()).url).toBe('https://'+ref+'.supabase.co');
  expect(readStagingConfig({...env(),STAGING_SUPABASE_ANON_KEY:jwt({role:'anon',ref})}).orgId).toBe(uuid(1));
 });
 it.each([
  ['production endpoint',{STAGING_SUPABASE_URL:'https://pvchgibllozuwickhfqz.supabase.co'}],
  ['production project with matching endpoint',{STAGING_PROJECT_REF:'pvchgibllozuwickhfqz',STAGING_SUPABASE_URL:'https://pvchgibllozuwickhfqz.supabase.co'}],
  ['missing acknowledgement',{STAGING_RELEASE_ACK:''}],
  ['wrong project URL',{STAGING_SUPABASE_URL:'https://otherprojectexamplex.supabase.co'}],
  ['extra path',{STAGING_SUPABASE_URL:'https://'+ref+'.supabase.co/auth/v1'}],
  ['query',{STAGING_SUPABASE_URL:'https://'+ref+'.supabase.co?test=1'}],
  ['credentials',{STAGING_SUPABASE_URL:'https://user:password@'+ref+'.supabase.co'}],
  ['secret key',{STAGING_SUPABASE_ANON_KEY:'sb_secret_fake'}],
  ['legacy privileged JWT',{STAGING_SUPABASE_ANON_KEY:jwt({role:'service_role',ref})}],
  ['legacy wrong project JWT',{STAGING_SUPABASE_ANON_KEY:jwt({role:'anon',ref:'wrong'})}],
  ['missing later password',{STAGING_OUTSIDER_PASSWORD:''}],
  ['duplicate role emails',{STAGING_VIEWER_EMAIL:'OWNER@invalid.example'}],
  ['invalid organization',{STAGING_ORG_ID:'not-a-uuid'}],
  ['same outsider organization',{STAGING_OUTSIDER_ORG_ID:uuid(1)}],
 ])('rejects %s',(_,patch)=>expect(()=>readStagingConfig({...env(),...patch})).toThrow());
 it('validates every additional fixture before sign-in',()=>{
  expect(()=>readPrivilegedConfig({...env(),STAGING_TRANSFER_REQUEST_ID:''})).toThrow(/TRANSFER_REQUEST_ID/);
  expect(()=>readPrivilegedConfig({...env(),STAGING_INVITE_TOKEN:'bad'})).toThrow(/invite token/);
 });
});

function fakeClients(config,change={}){
 const logouts=[];
 let index=0;
 const factory=vi.fn(()=>{
  const role=roles[index++]??'anon';
  const user={id:uuid(10+roles.indexOf(role)),email:config.users[role]?.email,email_confirmed_at:change.unverified===role?undefined:'2026-01-01T00:00:00Z'};
  if(change.sameId&&role==='viewer')user.id=uuid(10);
  const member=role==='outsider'?null:{role:role.startsWith('salesperson')?'member':role,job_function:role.startsWith('salesperson')?'salesperson':'general'};
  if(change.wrongRole&&role==='viewer')member.role='admin';
  let org;
  const query={eq:(key,value)=>{if(key==='organization_id')org=value;return query;},maybeSingle:async()=>({data:role==='outsider'&&org===config.outsiderOrgId&&!change.noOtherOrg?{role:'member'}:member,error:null})};
  return {
   auth:{
    signInWithPassword:async()=>change.fail===role?{error:{message:'secret not to print'},data:{}}:{data:{user,session:{user,access_token:'synthetic'}},error:null},
    signOut:vi.fn(async options=>{logouts.push([role,options]);return {error:change.cleanupFail===role?{message:'sensitive'}:null};}),
   },
   from:()=>({select:()=>query}),
  };
 });
 return {factory,logouts};
}

describe('Staging identities and cleanup',()=>{
 it('runs checks with six independent verified identities and one anonymous client',async()=>{
  const config=readStagingConfig(env());
  const {factory,logouts}=fakeClients(config);
  const run=vi.fn(async ctx=>expect(Object.keys(ctx.clients)).toEqual(roles));
  await withStagingClients(config,factory,run);
  expect(run).toHaveBeenCalledOnce();
  expect(factory).toHaveBeenCalledTimes(7);
  expect(logouts).toEqual(roles.map(role=>[role,{scope:'local'}]));
 });
 it.each([{sameId:true},{wrongRole:true},{fail:'viewer'},{noOtherOrg:true},{unverified:'outsider'}])('rejects mismatched identity/membership and cleans earlier sessions: %j',async change=>{
  const config=readStagingConfig(env());
  const {factory,logouts}=fakeClients(config,change);
  const run=vi.fn();
  await expect(withStagingClients(config,factory,run)).rejects.toThrow();
  expect(run).not.toHaveBeenCalled();
  expect(logouts).toHaveLength(change.fail?4:6);
 });
 it('does not report success if a staging test session could not be revoked',async()=>{
  const config=readStagingConfig(env());
  const {factory,logouts}=fakeClients(config,{cleanupFail:'owner'});
  await expect(withStagingClients(config,factory,()=>null)).rejects.toThrow(/cleanup failed/);
  expect(logouts).toHaveLength(6);
 });
 it('cleans all test sessions even if a permission assertion fails',async()=>{
  const config=readStagingConfig(env());
  const {factory,logouts}=fakeClients(config);
  await expect(withStagingClients(config,factory,()=>{throw Error('matrix failed')})).rejects.toThrow('matrix failed');
  expect(logouts).toHaveLength(6);
 });
});

function fakeReads(config,defect){
 const sessions=Object.fromEntries(roles.map((role,i)=>[role,{user:{id:uuid(10+i)}}]));
 const calls=[];
 const ok=data=>({data,error:null});
 const denied=(code='42501',message='permission denied')=>({data:null,error:{code,message}});
 const client=role=>({rpc:async(name,args)=>{
  calls.push([role,name]);
  if(defect==='unexpected error'&&role==='viewer'&&name==='list_team_invites')return denied('PGRST202');
  if(defect==='viewer platform access'&&role==='viewer'&&name==='platform_console_overview')return ok({});
  if(name==='preview_team_invite'){
   if(args.invite_token!==config.fixtures.STAGING_INVITE_TOKEN)return ok(defect==='invalid token leak'?[{}]:[]);
   return ok([{organization_name:'Synthetic workspace',invite_role:'member',invited_email_hint:defect==='full email leak'?'outsider@invalid.example':'o***@invalid.example',expires_at:'2099-01-01T00:00:00Z',invitation_status:'pending',current_account_matches:role==='anon'?null:role==='outsider'}]);
  }
  if(name==='list_team_invites'){
   if(!['admin','owner'].includes(role))return role==='anon'?denied():denied('P0001','Not authorized');
   return ok([{id:config.fixtures.STAGING_INVITE_ID,email:config.users.outsider.email,role:'member',created_at:'2026-01-01',expires_at:'2099-01-01',accepted_at:null,revoked_at:null,status:'pending'}]);
  }
  if(name==='get_ownership_transfer'){
   if(role==='anon'||role==='outsider')return denied();
   if(!['owner','salesperson_a'].includes(role)&&defect!=='transfer leak')return ok(null);
   return ok({id:config.fixtures.STAGING_TRANSFER_REQUEST_ID,organizationId:config.orgId,currentOwnerId:sessions.owner.user.id,successorId:sessions.salesperson_a.user.id,formerOwnerAccess:'member',createdAt:'2026-01-01',expiresAt:'2099-01-01'});
  }
  return denied();
 }});
 return {clients:Object.fromEntries(roles.map(role=>[role,client(role)])),sessions,anon:client('anon'),calls};
}
describe('Privileged read matrix assertions (synthetic API responses)',()=>{
 it('uses only five approved read RPCs across six authenticated roles and anonymous',async()=>{
  const config=readPrivilegedConfig(env());
  const ctx=fakeReads(config);
  await checkPrivilegedReads(config,ctx);
  expect(new Set(ctx.calls.map(c=>c[0]))).toEqual(new Set([...roles,'anon']));
  expect(new Set(ctx.calls.map(c=>c[1]))).toEqual(new Set(['preview_team_invite','list_team_invites','get_ownership_transfer','platform_console_overview','platform_hq_get_document']));
  expect(ctx.calls).toHaveLength(49);
 });
 it.each(['unexpected error','viewer platform access','invalid token leak','full email leak','transfer leak'])('fails closed for %s',async defect=>{
  const config=readPrivilegedConfig(env());
  await expect(checkPrivilegedReads(config,fakeReads(config,defect))).rejects.toThrow();
 });
});
