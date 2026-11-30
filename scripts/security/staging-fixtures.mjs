// Shared protection for manual, disposable real-Auth checks. No API calls in preflight.
export const roles=['owner','admin','salesperson_a','salesperson_b','viewer','outsider'];
const productionRef='pvchgibllozuwickhfqz';
export function assert(check,message){if(!check)throw new Error(message);}
export function readStagingConfig(env,fixtureKeys=[]){
 const required=name=>{
  const value=env[name]?.trim();
  if(!value)throw new Error(`Missing staging-only environment variable: ${name}`);
  return value;
 };
 assert(required('STAGING_RELEASE_ACK')==='disposable-auth-fixtures',
  'Refusing real-auth tests without explicit disposable fixture acknowledgement.');
 const ref=required('STAGING_PROJECT_REF');
 assert(/^[a-z0-9]{20}$/.test(ref)&&ref!==productionRef,'Refusing invalid or production project reference.');
 const url=required('STAGING_SUPABASE_URL');
 // Require this exact project endpoint, rather than a suffix match or arbitrary path.
 assert(url===`https://${ref}.supabase.co`||url===`https://${ref}.supabase.co/`,
  'Staging URL must be the exact separately approved project endpoint.');
 const publicKey=required('STAGING_SUPABASE_ANON_KEY');
 // New publishable keys and legacy project-bound anon JWTs only. Never a secret/admin key.
 let validKey=/^sb_publishable_[A-Za-z0-9_-]+$/.test(publicKey);
 if(!validKey){
  try{
   const parts=publicKey.split('.');
   const payload=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));
   validKey=parts.length===3&&parts.every(part=>/^[A-Za-z0-9_-]+$/.test(part))&&payload.role==='anon'&&payload.ref===ref;
  }catch{/* malformed key */}
 }
 assert(validKey,'A staging publishable key or project-bound anon JWT is required.');
 const orgId=required('STAGING_ORG_ID'),outsiderOrgId=required('STAGING_OUTSIDER_ORG_ID');
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 assert(uuid.test(orgId)&&uuid.test(outsiderOrgId)&&orgId.toLowerCase()!==outsiderOrgId.toLowerCase(),
  'Distinct valid staging organization IDs are required.');
 const fixtures=Object.fromEntries(fixtureKeys.map(key=>[key,required(key)]));
 const users=Object.fromEntries(roles.map(role=>{
  const upper=role.toUpperCase();
  return [role,{email:required(`STAGING_${upper}_EMAIL`),password:required(`STAGING_${upper}_PASSWORD`)}];
 }));
 assert(new Set(Object.values(users).map(u=>u.email.toLowerCase())).size===roles.length,
  'Staging fixture emails must be distinct.');
 return {url:`https://${ref}.supabase.co`,publicKey,orgId,outsiderOrgId,fixtures,users};
}

export async function withStagingClients(config,createClient,run){
 const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
 const clients={},sessions={};
 const connected=[];
 let completed=false;
 try{
  for(const role of roles){
   const client=createClient(config.url,config.publicKey,options);
   const {data,error}=await client.auth.signInWithPassword(config.users[role]);
   if(data?.session)connected.push(client);
   assert(!error&&data?.user?.id&&data?.session,`Failed to authenticate staging ${role} fixture`);
   assert(data.user.email?.toLowerCase()===config.users[role].email.toLowerCase()&&
    data.session.user?.id===data.user.id,`Unexpected identity for staging ${role}`);
   assert(Number.isFinite(Date.parse(data.user.email_confirmed_at)),`Staging ${role} email is not confirmed`);
   clients[role]=client;sessions[role]=data.session;
  }
  assert(new Set(Object.values(sessions).map(s=>s.user.id)).size===roles.length,
   'Staging fixture accounts must have distinct authenticated user IDs.');
  const anon=createClient(config.url,config.publicKey,options);
  for(const role of roles){
   const {data,error}=await clients[role].from('organization_members').select('role,job_function')
    .eq('organization_id',config.orgId).eq('user_id',sessions[role].user.id).maybeSingle();
   const expected=role.startsWith('salesperson_')?'member':role;
   assert(!error,`Could not verify staging ${role} membership`);
   assert(role==='outsider'?data===null:data?.role===expected&&
    (!role.startsWith('salesperson_')||data.job_function==='salesperson'),
    `Incorrect membership for staging ${role} fixture`);
  }
  const {data,error}=await clients.outsider.from('organization_members').select('role')
   .eq('organization_id',config.outsiderOrgId).eq('user_id',sessions.outsider.user.id).maybeSingle();
  assert(!error&&data?.role,'Outsider fixture must belong to the second staging organization.');
  const result=await run({clients,sessions,anon});
  completed=true;
  return result;
 }finally{
  // Revoke only each test session, never all other sessions for the account.
  // A failed cleanup cannot mask a test error or prevent other attempts.
  const cleanup=await Promise.allSettled(connected.map(async client=>{
   const {error}=await client.auth.signOut({scope:'local'});
   assert(!error,'Staging session cleanup failed.');
  }));
  if(cleanup.some(result=>result.status==='rejected')){
   // Static message; Auth errors may include identity details.
   if(completed)throw new Error('Staging session cleanup failed after the matrix.');
   console.warn('WARNING: one or more staging JWT sessions could not be revoked locally.');
  }
 }
}
