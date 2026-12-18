import {useEffect,useRef,useState,type FormEvent} from 'react';
import {MilestoneFormActions} from './MilestoneFormActions';
import type {Project} from '../types/crm';
import type {GmailThreadDetails,GmailThreadSummary} from '../services/gmailRead359a';
import {linkedEmailMilestone,prepareEmailMilestone,rememberEmailMilestone,suggestEmailMilestone}
 from '../services/emailProjectAction';
import {actionGroupName,PROJECT_ACTION_TITLE_LIMIT} from '../services/projectActions';
import {loadProjectActions,saveProjectActions,type ProjectActionSnapshot}
 from '../services/projectActionRepository';
import {emailWorkspaceScope} from '../services/emailThreadLinks359a';
import {canEditTeamArea} from '../services/teamDepartments';
import {useAuthStore} from '../store/authStore';
import {useCrmStore} from '../store/crmStore';
import {useGmailSessionStore,validGmailToken} from '../store/gmailSession359a';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';

export function EmailProjectAction({thread,details,scope,mailbox,deals,suggestedDealId,onSaved,onCancel}:{
 thread:GmailThreadSummary;details:GmailThreadDetails|null;scope:string;mailbox:string;
 deals:readonly Project[];suggestedDealId?:string;onSaved:(message:string)=>void;onCancel:()=>void;
}){
 const latest=details?.summary.id===thread.id?details.messages.at(-1):undefined;
 const [suggestion]=useState(()=>suggestEmailMilestone(thread.subject,latest?.text??''));
 const [dealId,setDealId]=useState(suggestedDealId??'');
 const [checked,setChecked]=useState(false);
 const [snapshot,setSnapshot]=useState<{dealId:string;data:ProjectActionSnapshot}|null>(null);
 const [actionId,setActionId]=useState('');
 const [title,setTitle]=useState(suggestion.title);
 const [dueDate,setDueDate]=useState(suggestion.dueDate);
 const [error,setError]=useState('');
 const [loading,setLoading]=useState(false);
 const [saving,setSaving]=useState(false);
 const [version,reload]=useState(0);
 const busy=useRef(false);
 const rows=snapshot?.dealId===dealId?snapshot.data.rows:[];
 const source=dealId?linkedEmailMilestone(scope,mailbox,dealId,thread.id):undefined;
 const sourceRow=rows.find(row=>row.id===source);
 const selected=rows.find(row=>row.id===actionId);

 function liveOrganization(id:string){
  const auth=useAuthStore.getState(),gmail=useGmailSessionStore.getState();
  if(!auth.organizationId||emailWorkspaceScope(auth.mode,auth.organizationId,auth.user?.id)!==scope||
   useRolePerspectiveStore.getState().activePerspective||
   !canEditTeamArea(auth.teamRole,auth.teamDepartment,'crm')||
   validGmailToken(scope)?.mailbox!==mailbox||
   !gmail.threads.some(item=>item.id===thread.id&&
    item.latestMessageId===thread.latestMessageId&&item.date===thread.date)||
   !useCrmStore.getState().projects.some(deal=>deal.id===id))return null;
  return auth.organizationId;
 }

 useEffect(()=>{
  setError('');setSnapshot(null);setActionId('');setChecked(false);
  setTitle(suggestion.title);setDueDate(suggestion.dueDate);
  if(!dealId){setLoading(false);return;}
  const orgId=liveOrganization(dealId);
  if(!orgId){setLoading(false);setError('Choose a deal you can edit while connected to Gmail.');return;}
  let active=true;
  setLoading(true);
  void loadProjectActions({mode:'cloud',organizationId:orgId,dealId}).then(data=>{
   if(!active)return;
   setSnapshot({dealId,data});
   const remembered=linkedEmailMilestone(scope,mailbox,dealId,thread.id);
   const match=data.rows.find(row=>row.id===remembered);
   if(match){setActionId(match.id);setDueDate(suggestion.dueDate||match.dueDate);}
  }).catch(reason=>{
   if(active)setError(reason instanceof Error?reason.message:'Could not load the deal checklist.');
  }).finally(()=>{if(active)setLoading(false);});
  return ()=>{active=false;};
 },[dealId,version,scope,mailbox,thread.id,suggestion]);

 async function submit(event:FormEvent) {
  event.preventDefault();
  if(!checked||busy.current||snapshot?.dealId!==dealId)return;
  const orgId=liveOrganization(dealId);
  if(!orgId){setError('Gmail or deal access changed. Nothing was saved.');return;}
  busy.current=true;setSaving(true);setError('');
  try {
   const planned=prepareEmailMilestone(snapshot.data.rows,{actionId,title,dueDate,
    linkedId:linkedEmailMilestone(scope,mailbox,dealId,thread.id)});
   await saveProjectActions({mode:'cloud',organizationId:orgId,dealId},snapshot.data,planned.rows);
   let sourceSaved=false;
   try {
    if(liveOrganization(dealId)){
     rememberEmailMilestone(scope,mailbox,{dealId,actionId:planned.id,threadId:thread.id});
     sourceSaved=true;
    }
   } catch {/* The milestone was confirmed even if this browser denies storage. */}
   onSaved(sourceSaved?'Project milestone saved. Source email linked in this browser.':
    'Project milestone saved. This browser could not keep the source email link.');
  } catch(reason) {
   setError(reason instanceof Error?reason.message:'The milestone save could not be confirmed.');
   setChecked(false);
  } finally {busy.current=false;setSaving(false);}
 }
 return <form className="ss-email-milestone-form" aria-label="Email to Project Actions" onSubmit={event=>void submit(event)}>
  <label>Deal<select required value={dealId} disabled={saving} onChange={event=>{
   setSnapshot(null);setDealId(event.target.value);setChecked(false);
  }}><option value="">Choose a deal</option>
   {deals.map(deal=><option key={deal.id} value={deal.id}>{deal.name}{deal.companyName?' · '+deal.companyName:''}</option>)}
  </select></label>
  {loading&&<p role="status">Loading checklist…</p>}
  {snapshot?.dealId===dealId&&<>
   <label>Milestone<select value={actionId} disabled={saving||!!sourceRow} onChange={event=>{
    const id=event.target.value;
    setActionId(id);setChecked(false);
    setDueDate(suggestion.dueDate||rows.find(row=>row.id===id)?.dueDate||'');
   }}>
    <option value="">Add a new milestone</option>
    {rows.filter(row=>!row.completed||row.id===sourceRow?.id).map(row=><option key={row.id} value={row.id}>
     {row.group!=='project'?actionGroupName(row)+': ':''}{row.title}{row.completed?' (complete)':''}</option>)}
   </select></label>
   {sourceRow&&<p>This email is already linked to this milestone on the selected deal.</p>}
   {sourceRow?.completed?<p>Reopen the milestone on the deal before changing its date.</p>:<>
    {!selected&&<label>Title<input value={title} required maxLength={PROJECT_ACTION_TITLE_LIMIT}
     disabled={saving} onChange={event=>{setTitle(event.target.value);setChecked(false);}}/></label>}
    <label>{selected?'New due date':'Due date'}<input type="date" min="1000-01-01" max="9999-12-31"
     required={!!selected} value={dueDate} disabled={saving}
     onChange={event=>{setDueDate(event.target.value);setChecked(false);}}/></label>
    {suggestion.dueDate&&<p>Suggested from this email. Check that it is the deadline you want.</p>}
    {selected&&<p className="ss-email-milestone-diff">Current: <strong>{selected.dueDate||'No date'}</strong>
     {' → New: '}<strong>{dueDate||'No date selected'}</strong></p>}
    <label className="ss-email-milestone-confirm"><input type="checkbox" checked={checked} disabled={saving}
     onChange={event=>setChecked(event.target.checked)}/>I’ve reviewed the milestone and date.</label>
    <p>The Gmail link is private to this browser and mailbox. No email body is saved.</p>
   </>}
  </>}
  {error&&<div role="alert" className="ss-email-error">{error}{' '}
   <button type="button" disabled={saving} onClick={()=>reload(value=>value+1)}>Reload checklist</button></div>}
  <MilestoneFormActions saving={saving} onCancel={onCancel}
   submit={snapshot?.dealId===dealId&&!sourceRow?.completed
    ? (selected?'Update milestone date':'Add milestone') : undefined}
   submitDisabled={!checked||(selected?(!dueDate||dueDate===selected.dueDate):!title.trim())}/>
 </form>;
}
