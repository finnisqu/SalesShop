import {supabase} from '../lib/supabase';
import {usePersonalTaskStore,type PersonalTask} from '../store/personalTaskStore';

interface TaskDocument {schemaVersion:1;tasks:PersonalTask[];}
const DOCUMENT_KEY='tasks';
// Only an absent database row means there is no prior task document. An
// unreadable or newer-format existing row must never be replaced by an empty
// interpretation, including when it contains tasks from other workspaces.
function readDocument(value:unknown):PersonalTask[]{
  const unreadable=()=>new Error('Cloud task document is unreadable. No existing cloud tasks were overwritten.');
  if(!value||typeof value!=='object')throw unreadable();
  const record=value as Partial<TaskDocument>;
  if(record.schemaVersion!==1||!Array.isArray(record.tasks))throw unreadable();
  if(!record.tasks.every(t=>t&&typeof t.id==='string'&&typeof t.title==='string'
    &&typeof t.updatedAt==='string'))throw unreadable();
  return record.tasks;
}
const TASK_CLOUD_RETRY_EVENT='salesshop:retry-personal-task-cloud-sync';
/** Explicit user retry. Dispatch only a scope identifier, never task data. */
export function requestPersonalTaskCloudRetry(scope:string){
  if(typeof window!=='undefined')window.dispatchEvent(
    new CustomEvent(TASK_CLOUD_RETRY_EVENT,{detail:{scope}}));
}
/** Prefer explicit tombstones on equal clocks; never resurrect a deleted
 * task merely because another device sent an equally-timestamped edit. */
export function taskWinsMerge(candidate:PersonalTask,existing:PersonalTask):boolean{
  const a=Date.parse(candidate.updatedAt),b=Date.parse(existing.updatedAt);
  const aValid=Number.isFinite(a),bValid=Number.isFinite(b);
  // A corrupt offline clock/string must never outrank the valid cloud copy.
  if(aValid!==bValid)return aValid;
  if(aValid&&bValid&&a!==b)return a>b;
  // Different ISO strings can represent the same instant. Never compare
  // their spelling; preserve tombstones on equal or untrusted clocks.
  if(Boolean(candidate.deletedAt)!==Boolean(existing.deletedAt))return Boolean(candidate.deletedAt);
  return false; // Stable tie: retain existing remote record
}
/** Submission confirmation is monotonic evidence. A different device can
 * update a protected bid Task's title/due date with a later timestamp but
 * must not erase proof already recorded by a confirmed customer submission.
 * Keep the winning record's status/checklist/tombstone and only restore
 * proof for the exact same Task, Deal and workspace. */
export function preserveBidSubmissionProof(
 winner:PersonalTask,other:PersonalTask,
):PersonalTask{
 if(winner.deletedAt||other.deletedAt||
  !winner.sourceObjectId?.startsWith('deal-submit:')||
  winner.sourceObjectId!==other.sourceObjectId||
  (winner.workspaceScope&&other.workspaceScope&&
   winner.workspaceScope!==other.workspaceScope))return winner;
 const evidence=[winner.submissionConfirmedAt,other.submissionConfirmedAt]
  .filter((value):value is string=>typeof value==='string'&&
   Number.isFinite(Date.parse(value)))
  .sort((a,b)=>Date.parse(a)-Date.parse(b))[0];
 return evidence&&winner.submissionConfirmedAt!==evidence
  ?{...winner,submissionConfirmedAt:evidence}:winner;
}

export function mergePrivateTasks(local:readonly PersonalTask[],remote:readonly PersonalTask[]):PersonalTask[]{
  const all=new Map<string,PersonalTask>();
  for(const task of [...remote,...local]){
    const old=all.get(task.id);
    if(!old){all.set(task.id,task);continue;}
    const winner=taskWinsMerge(task,old)?task:old;
    const loser=winner===task?old:task;
    all.set(task.id,preserveBidSubmissionProof(winner,loser));
  }
  return Array.from(all.values()).sort((a,b)=>
    b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
}
/** Reuses the per-user private_documents RLS policy. A row with document_key
 * "tasks" is never associated with the organization or any public CRM table.
 * Local writes remain authoritative until acknowledged by the server. */
export function startPersonalTaskCloudSync(scope:string,userId:string):()=>void{
  if(!supabase||typeof window==='undefined'||typeof document==='undefined')return()=>{};
  const client=supabase;
  let cancelled=false,initializing=true,suppress=false,timer:ReturnType<typeof setTimeout>|null=null;
  let saving:Promise<void>|null=null,dirty=false;
  let lastRecoveryRetry:number|undefined;
  const store=usePersonalTaskStore;
  const active=()=>!cancelled&&store.getState().scope===scope;
  if(!active())return()=>{};
  // Reject old-scope successes, errors, and requeues, not just old writes.
  const status:ReturnType<typeof store.getState>['setSyncStatus']=(state,error)=>{
    if(active())store.getState().setSyncStatus(state,error);
  };
  status('loading');
  const fetchRemote=async():Promise<PersonalTask[]>=>{
    const {data,error}=await client.from('private_documents')
      .select('document').eq('owner_id',userId).eq('document_key',DOCUMENT_KEY).maybeSingle();
    if(error)throw error;
    return data===null?[]:readDocument(data?.document);
  };
  const upload=async()=>{
    if(!active())return;
    if(saving){dirty=true;return;}
    saving=(async()=>{
      try{
        const remote=await fetchRemote();
        if(!active())return;
        const latest=store.getState().tasks;
        const merged=mergePrivateTasks(latest,remote.filter(task=>task.workspaceScope===scope));
        // Never replace current local work with an outdated cloud response.
        suppress=true;store.getState().receiveCloud(scope,merged);suppress=false;
        // Preserve other company scopes owned by this user in the same private
        // document. Tasks remain invisible to other users through RLS.
        const document:TaskDocument={schemaVersion:1,
          tasks:[...remote.filter(task=>task.workspaceScope!==scope),...merged]};
        if(!active())return;
        const {error}=await client.from('private_documents').upsert({
          owner_id:userId,document_key:DOCUMENT_KEY,document,
        },{onConflict:'owner_id,document_key'});
        if(error)throw error;
        // A newer edit may be queued while this older save is in flight.
        // Do not show "Saved" until that latest version is acknowledged.
        if(active()&&
          !dirty&&!timer&&store.getState().tasks===merged)status('saved');
      }catch(error){
        suppress=false;
        if(active()&&!dirty&&!timer)status('error',error instanceof Error?error.message:'Task cloud sync failed');
      }
    })();
    try{await saving;}finally{
      saving=null;
      if(dirty&&active()){dirty=false;queue();}
    }
  };
  const queue=()=>{
    if(!active()||initializing)return;
    if(timer)clearTimeout(timer);
    status('pending');
    timer=setTimeout(()=>{timer=null;void upload();},650);
  };
  // Offline errors otherwise stay red indefinitely unless the user edits
  // another Task. Retry on reconnect or foreground, but never in a new scope.
  const retryFailed=(force=false)=>{
    if(!active()||initializing||store.getState().syncStatus!=='error')return;
    if(!force&&lastRecoveryRetry!==undefined&&Date.now()-lastRecoveryRetry<15000)return;
    lastRecoveryRetry=Date.now();
    queue();
  };
  const retryWhenVisible=()=>{if(document.visibilityState==='visible')retryFailed();};
  const retryWhenOnline=()=>retryFailed();
  const retryOnDemand=(event:Event)=>{
    if((event as CustomEvent<{scope:string}>).detail?.scope===scope)retryFailed(true);
  };
  window.addEventListener('online',retryWhenOnline);
  window.addEventListener(TASK_CLOUD_RETRY_EVENT,retryOnDemand);
  document.addEventListener('visibilitychange',retryWhenVisible);
  const subscription=store.subscribe((next,previous)=>{
    if(!active()||next.scope!==scope||suppress||next.tasks===previous.tasks)return;
    queue();
  });
  void (async()=>{
    try{
      const remote=await fetchRemote();
      if(!active())return;
      const local=store.getState().tasks;
      const remoteInScope=remote.filter(task=>task.workspaceScope===scope);
      const merged=mergePrivateTasks(local,remoteInScope);
      suppress=true;store.getState().receiveCloud(scope,merged);suppress=false;
      initializing=false;
      // Ensure old device-only Home tasks are uploaded on first connection.
      if(JSON.stringify(merged)!==JSON.stringify(remoteInScope))queue();
      else status('saved');
    }catch(error){
      suppress=false;initializing=false;
      status('error',error instanceof Error?error.message:'Could not load cloud tasks');
    }
  })();
  return()=>{
    cancelled=true;subscription();
    window.removeEventListener('online',retryWhenOnline);
    window.removeEventListener(TASK_CLOUD_RETRY_EVENT,retryOnDemand);
    document.removeEventListener('visibilitychange',retryWhenVisible);
    if(timer)clearTimeout(timer);
  };
}
