#!/usr/bin/env node
// Manual read-only RPC gate: seeded disposable fixtures, never production.
import {pathToFileURL} from 'node:url';
import {createClient} from '@supabase/supabase-js';
import {assert,roles,readStagingConfig,withStagingClients} from './staging-fixtures.mjs';

const keys=['STAGING_INVITE_TOKEN','STAGING_INVITE_ID','STAGING_TRANSFER_REQUEST_ID'];
const previewFields=['organization_name','invite_role','invited_email_hint','expires_at','invitation_status','current_account_matches'];
const inviteFields=['id','email','role','created_at','expires_at','accepted_at','revoked_at','status'];
const transferFields=['id','organizationId','currentOwnerId','successorId','formerOwnerAccess','createdAt','expiresAt'];
const exactFields=(row,fields)=>row&&Object.keys(row).length===fields.length&&fields.every(key=>Object.hasOwn(row,key));
export function readPrivilegedConfig(env){
 const config=readStagingConfig(env,keys);
 assert(/^[0-9a-f]{64}$/.test(config.fixtures.STAGING_INVITE_TOKEN),'A seeded staging invite token is required.');
 for(const key of keys.slice(1))assert(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(config.fixtures[key]),`Invalid staging fixture: ${key}`);
 return config;
}

export async function checkPrivilegedReads(config,{clients,sessions,anon}){
 const all={...clients,anon};
 const rpc=(role,name,args={})=>all[role].rpc(name,args);
 async function allowed(role,name,args){
  const {data,error}=await rpc(role,name,args);
  assert(!error,`${role}/${name} expected successful read`);
  return data;
 }
 async function denied(role,name,args,code='42501',message){
  const {error}=await rpc(role,name,args);
  assert(error?.code===code&&(!message||error.message===message),`${role}/${name} expected authorization rejection`);
 }
 const {STAGING_INVITE_TOKEN:token,STAGING_INVITE_ID:inviteId,STAGING_TRANSFER_REQUEST_ID:requestId}=config.fixtures;
 const invitedEmail=config.users.outsider.email.toLowerCase();
 const [mailbox,domain]=invitedEmail.split('@');
 const hint=mailbox[0]+'***@'+domain;
 const orgArgs={target_organization:config.orgId};
 for(const role of [...roles,'anon']){
  for(const invalid of ['not-a-token','0'.repeat(64)]){
   const rows=await allowed(role,'preview_team_invite',{invite_token:invalid});
   assert(Array.isArray(rows)&&rows.length===0,`${role}/preview_team_invite leaked an invalid token`);
  }
  const rows=await allowed(role,'preview_team_invite',{invite_token:token});
  assert(Array.isArray(rows)&&rows.length===1&&exactFields(rows[0],previewFields),`${role}/preview_team_invite wrong response shape`);
  const row=rows[0];
  assert(row.invited_email_hint===hint&&row.invitation_status==='pending'&&row.invite_role==='member'&&
   typeof row.organization_name==='string'&&row.organization_name.length>0&&
   Date.parse(row.expires_at)>Date.now()&&row.current_account_matches===(role==='anon'?null:role==='outsider'),
   `${role}/preview_team_invite fixture or masking mismatch`);

  if(role==='owner'||role==='admin'){
   const list=await allowed(role,'list_team_invites',orgArgs);
   assert(Array.isArray(list)&&list.every(row=>exactFields(row,inviteFields))&&
    list.some(row=>row.id===inviteId&&row.email===invitedEmail&&row.status==='pending'&&row.role==='member'),
    `${role}/list_team_invites missing seeded invite or unexpected response fields`);
  }else if(role==='anon')await denied(role,'list_team_invites',orgArgs);
  else await denied(role,'list_team_invites',orgArgs,'P0001','Not authorized');

  if(role==='owner'||role==='salesperson_a'){
   const row=await allowed(role,'get_ownership_transfer',orgArgs);
   assert(exactFields(row,transferFields)&&row.id===requestId&&row.organizationId===config.orgId&&
    row.currentOwnerId===sessions.owner.user.id&&row.successorId===sessions.salesperson_a.user.id&&
    Date.parse(row.expiresAt)>Date.now(),`${role}/get_ownership_transfer missing expected seeded request`);
  }else if(role==='anon'||role==='outsider')await denied(role,'get_ownership_transfer',orgArgs);
  else assert(await allowed(role,'get_ownership_transfer',orgArgs)===null,`${role}/get_ownership_transfer leaked a nonparticipating request`);

  // Ordinary tenant owners/admins are not platform operators.
  await denied(role,'platform_console_overview',{});
  await denied(role,'platform_hq_get_document',{p_kind:'settings'});
 }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const config=readPrivilegedConfig(process.env);
 await withStagingClients(config,createClient,context=>checkPrivilegedReads(config,context));
 console.log('PASS: staged privileged reads — invite masking, transfer participants, invite administration and platform isolation.');
}
