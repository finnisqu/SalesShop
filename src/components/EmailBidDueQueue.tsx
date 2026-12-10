import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {emailWorkspaceScope} from '../services/emailThreadLinks359a';
import {gmailActivitySourceKey} from '../services/gmailActivity363';
import {gmailBidDueCandidates,validGmailBidDate,type GmailBidCandidate,type GmailBidCutoff} from '../services/gmailBidDue';
import type {GmailThreadSummary} from '../services/gmailRead359a';
import {recordNameKey} from '../services/recordNameKey';
import {localDateKey} from '../services/salesCalendar';
import {canEditTeamArea} from '../services/teamDepartments';
import {useAuthStore} from '../store/authStore';
import {useCrmStore} from '../store/crmStore';
import {useGmailSessionStore,validGmailToken} from '../store/gmailSession359a';
import {taskScope,usePersonalTaskStore} from '../store/personalTaskStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import './email-bid-due.css';

type Draft={kind:'deal'|'task';candidate:GmailBidCandidate;cutoff?:GmailBidCutoff;
 title:string;dueDate:string;dealId:string};

export function EmailBidDueQueue({threads,scope,mailbox,canWrite,onOpenThread}:{
 threads:readonly GmailThreadSummary[];scope:string|null;mailbox:string;canWrite:boolean;
 onOpenThread:(id:string)=>void;
}){
 const candidates=useMemo(()=>gmailBidDueCandidates(threads),[threads]);
 const today=localDateKey(new Date());
 const groups=useMemo(()=>{
  const projects=new Map<string,GmailBidCandidate[]>();
  for(const candidate of candidates){
   const previous=projects.get(candidate.projectKey);
   if(previous)previous.push(candidate);else projects.set(candidate.projectKey,[candidate]);
  }
  const priority=(rows:GmailBidCandidate[])=>{
   const dates=rows.flatMap(row=>row.cutoffs.map(cutoff=>cutoff.date)).sort();
   const upcoming=dates.find(date=>date>=today);
   return upcoming?{group:0,date:upcoming}:dates.length?
    {group:2,date:dates[dates.length-1]}:{group:1,date:''};
  };
  return [...projects.values()].map(rows=>({rows,...priority(rows)}))
   .sort((a,b)=>a.group-b.group||(a.group===2?b.date.localeCompare(a.date):a.date.localeCompare(b.date)))
   .map(group=>group.rows);
 },[candidates,today]);
 const deals=useCrmStore(state=>state.projects);
 const [draft,setDraft]=useState<Draft|null>(null);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const saving=useRef(false);
 const identity=useRef({scope,mailbox});
 const reviewRef=useRef<HTMLFormElement>(null);
 const summaryRef=useRef<HTMLElement>(null);
 const disclosureRef=useRef<HTMLDetailsElement>(null);
 useEffect(()=>{
  identity.current={scope,mailbox};setDraft(null);setNotice('');setError('');
 },[scope,mailbox]);
 useEffect(()=>{
  if(draft)reviewRef.current?.querySelector('input')?.focus();
 // Move focus only when entering a different review, not as the user edits.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[draft?.candidate.thread.id,draft?.kind,draft?.cutoff?.sourceText]);

 const hasCurrentSource=(thread:GmailThreadSummary)=>{
  const auth=useAuthStore.getState(), gmail=useGmailSessionStore.getState();
  return !!scope&&auth.ready&&identity.current.scope===scope&&identity.current.mailbox===mailbox&&
   !useRolePerspectiveStore.getState().activePerspective&&
   emailWorkspaceScope(auth.mode,auth.organizationId,auth.user?.id)===scope&&
   gmail.scope===scope&&validGmailToken(scope)?.mailbox===mailbox&&gmail.threads.some(item=>
    item.id===thread.id&&item.latestMessageId===thread.latestMessageId&&item.date===thread.date&&
    item.subject===thread.subject&&item.snippet===thread.snippet);
 };
 const start=(candidate:GmailBidCandidate,kind:Draft['kind'],cutoff?:GmailBidCutoff)=>{
  const auth=useAuthStore.getState();
  if(!canWrite||saving.current||!hasCurrentSource(candidate.thread)||
   !canEditTeamArea(auth.teamRole,auth.teamDepartment,'crm'))return;
  setError('');setNotice('');
  const title=candidate.project??'';
  const existing=title?deals.filter(deal=>recordNameKey(deal.name)===recordNameKey(title)):[];
  setDraft({kind,candidate,cutoff,title:kind==='deal'?title:
   (title?'Bid: '+title+(candidate.gc?' · '+candidate.gc:''):'').slice(0,240),
   dueDate:cutoff?.date??'',dealId:existing.length===1?existing[0].id:''});
 };
 const save=(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(!draft||saving.current)return;
  setError('');setNotice('');
  const activeDraft=draft;
  const title=activeDraft.title.trim();
  if(!title||title.length>(activeDraft.kind==='deal'?180:240)){
   setError('Enter a name for the '+(activeDraft.kind==='deal'?'Deal.':'Task.'));return;
  }
  if(activeDraft.kind==='task'&&!validGmailBidDate(activeDraft.dueDate)){
   setError('Confirm the cutoff date before creating the Task.');return;
  }
  const check=()=>{
   const auth=useAuthStore.getState();
   if(!canWrite||!hasCurrentSource(activeDraft.candidate.thread)||!auth.organizationId||
    !canEditTeamArea(auth.teamRole,auth.teamDepartment,'crm'))
    throw new Error('The workspace, email or permissions changed. Reopen the bid invitation.');
   return auth;
  };
  saving.current=true;setBusy(true);
  void (async()=>{
   try{
    const auth=check();
    const token=validGmailToken(scope)?.token;
    const crm=useCrmStore.getState();
    if(!crm.hydrated)throw new Error('SalesShop records are still loading. Try again.');
    if(activeDraft.kind==='deal'){
     if(crm.projects.some(deal=>recordNameKey(deal.name)===recordNameKey(title)))
      throw new Error('A Deal with this name already exists. Select it when creating a Task instead.');
     if(!crm.createProject(title,'Discovery'))throw new Error('SalesShop could not create the Deal.');
     setNotice('Deal created. No deadline was set on the Deal.');
    }else{
     const thread=activeDraft.candidate.thread;
     const fingerprint=await gmailActivitySourceKey(auth.organizationId!,mailbox,thread.id);
     const current=check();
     if(!token||validGmailToken(scope)?.token!==token)
      throw new Error('Gmail authorization changed. Reopen the bid invitation.');
     const account=taskScope(current.mode,current.organizationId,current.user?.id);
     const tasks=usePersonalTaskStore.getState();
     if(!account||account!==tasks.scope||tasks.syncStatus==='loading')
      throw new Error('Personal Tasks are not ready. Try again.');
     const selectedDeal=activeDraft.dealId?
      useCrmStore.getState().projects.find(deal=>deal.id===activeDraft.dealId):undefined;
     if(activeDraft.dealId&&!selectedDeal)throw new Error('The selected Deal is no longer available.');
     const sourceObjectId='gmail-bid-review:'+fingerprint+':'+activeDraft.dueDate;
     if(tasks.tasks.some(task=>task.sourceObjectId===sourceObjectId&&!task.deletedAt))
      throw new Error('A private Task already exists for this email and cutoff date.');
     if(!tasks.createTask(title,{type:'todo',status:'open',dueDate:activeDraft.dueDate,
      queue:'Bids',sourceObjectId,
      ...(selectedDeal?{associations:[{type:'project',id:selectedDeal.id}]}:{})}))
      throw new Error('SalesShop could not create the private Task.');
     setNotice('Private Task created for '+activeDraft.dueDate+'.');
    }
    setDraft(null);requestAnimationFrame(()=>summaryRef.current?.focus());
   }catch(cause){
    setError(cause instanceof Error?cause.message:'SalesShop could not save this bid item.');
   }finally{
    saving.current=false;setBusy(false);
   }
  })();
 };
 const cancel=()=>{
  setDraft(null);setError('');
  requestAnimationFrame(()=>summaryRef.current?.focus());
 };
 return <details ref={disclosureRef} className="ss-email-bid-due">
  <summary ref={summaryRef}>Bid Due <span>{candidates.length}</span></summary>
  <section className="ss-email-bid-body" aria-label="Bid Due review">
   <p>Possible bid invitations from the conversations loaded below. Check the original email before relying on a deadline. Separate senders and cutoffs stay separate.</p>
   {notice&&<p className="ss-email-notice" role="status">{notice}</p>}
   {draft&&<form ref={reviewRef} className="ss-email-bid-review" onSubmit={save}
    aria-label={draft.kind==='deal'?'Review new Deal':'Review private bid Task'}>
    <strong>{draft.kind==='deal'?'Review new Deal':'Review private bid Task'}</strong>
    <label>{draft.kind==='deal'?'Deal name':'Task title'}
     <input required maxLength={draft.kind==='deal'?180:240} value={draft.title}
      disabled={busy} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
    {draft.kind==='task'?<>
     <label>Confirm cutoff date<input type="date" required value={draft.dueDate}
      disabled={busy} onChange={event=>setDraft({...draft,dueDate:event.target.value})}/></label>
     {draft.cutoff&&<small>From email: {draft.cutoff.sourceText}{draft.cutoff.inferredYear?' (year suggested)':''}.
      SalesShop saves the date, not the time of day.</small>}
     <label>Link to Deal (optional)<select value={draft.dealId} disabled={busy}
      onChange={event=>setDraft({...draft,dealId:event.target.value})}>
      <option value="">No linked Deal</option>
      {[...deals].sort((a,b)=>a.name.localeCompare(b.name)).map(deal=><option key={deal.id}
       value={deal.id}>{deal.name}{deal.companyName?' · '+deal.companyName:''}</option>)}
     </select></label>
    </>:<small>This creates a Discovery Deal only. It does not assign a GC, set a deadline or attach the email.</small>}
    {error&&<p className="ss-email-error" role="alert">{error}</p>}
    <div className="ss-email-bid-actions">
     <button type="submit" disabled={busy||!canWrite}>{draft.kind==='deal'?'Create Deal':'Create private Task'}</button>
     <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
    </div>
   </form>}
   {!groups.length&&<p>No likely bid invitations in the loaded conversations. Search Gmail for invitations or load more mail.</p>}
   {groups.map(group=><div key={group[0].projectKey} className="ss-email-bid-project">
    <h4>{group[0].project??'Project name not detected'}</h4>
    {group.map(candidate=><article key={candidate.thread.id} className="ss-email-bid-thread">
     <div className="ss-email-bid-source">
      <div><strong>{candidate.gc?'GC: '+candidate.gc:'Sender: '+candidate.sender}</strong>
       <small>{candidate.thread.subject}</small></div>
      <div className="ss-email-bid-actions">
       <button type="button" disabled={busy} onClick={()=>{
        if(!hasCurrentSource(candidate.thread))return;
        if(disclosureRef.current)disclosureRef.current.open=false;
        setDraft(null);setError('');setNotice('');
        onOpenThread(candidate.thread.id);
       }}>Open email</button>
       {canWrite&&<button type="button" disabled={busy} onClick={()=>start(candidate,'deal')}>Review Deal</button>}
      </div>
     </div>
     {candidate.cutoffs.length?candidate.cutoffs.map(cutoff=>
      <div className="ss-email-bid-cutoff" key={cutoff.date+'|'+cutoff.sourceText}>
       <span><strong>{cutoff.date}</strong>{cutoff.inferredYear&&' (year suggested)'}
        <small>{cutoff.sourceText}</small></span>
       {canWrite&&<button type="button" disabled={busy} onClick={()=>start(candidate,'task',cutoff)}>Review Task</button>}
      </div>):<div className="ss-email-bid-cutoff"><span>No cutoff detected in the preview.</span>
       {canWrite&&<button type="button" disabled={busy} onClick={()=>start(candidate,'task')}>Review Task</button>}
      </div>}
    </article>)}
   </div>)}
  </section>
 </details>;
}
