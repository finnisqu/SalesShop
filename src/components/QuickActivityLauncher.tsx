import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {createPortal} from 'react-dom';
import {useCrmStore} from '../store/crmStore';
import {useQuoteStore} from '../store/quoteStore';
import {useAuthStore} from '../store/authStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {canEditTeamArea} from '../services/teamDepartments';
import {ActivityRelatedQuickCreate} from './ActivityRelatedQuickCreate';
import {ActivityLinkedDealEdit} from './ActivityLinkedDealEdit';
import {isOurOrgCompany} from '../services/ourOrganizationDirectory';
import {TaskAssociationsField,type AssociationCreateRequest,type AssociationPickerControls} from './TaskAssociationsField';
import {PreviewPanelHeading,PreviewPanelClose,PreviewPanelActions} from './PreviewPanelChrome';
import {RecordFormFeedback} from './RecordFormFeedback';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import {useModalScrollLock} from '../lib/useModalScrollLock';
import {MobileSheetHandle} from './MobileSheetHandle';
import {usePersonalTaskStore,taskScope,normalizedTaskAssociations,
 type TaskAssociation,type TaskLink} from '../store/personalTaskStore';
import {taskActivityMethod,type ActivityComposerRequest}
 from '../services/taskActivityWorkflow';
import {localDateKey} from '../services/salesCalendar';
import {activityAttemptId,recordActivityOnce} from '../services/activitySaveRecovery351d';
import {unavailableTaskAssociations,unavailableAssociationSaveError,
 type AssociationVerifiedTypes} from '../services/taskAssociationIntegrity351f';
import {activityRelationsWithContext,primaryActivityRelations,type ActivityRelation}
 from '../services/activityRelations';
import {draftStorageKey,readSavedDraft,writeSavedDraft,clearSavedDraft} from '../services/draftRecovery';
import './sales-calendar.css';

type Method='general'|'email'|'call'|'text'|'video-call'|'in-person';
interface ActivityDraft {
 open:boolean;method:Method;notes:string;occurred:string;links:TaskAssociation[];
 createFollowUp?:boolean;followUpDate?:string;followUpTitle?:string|null;workflowTaskId?:string|null;
 pendingActivityId?:string|null;
}
const methods:ReadonlyArray<{id:Method;label:string}>=[
 {id:'general',label:'General'},{id:'call',label:'Call'},{id:'email',label:'Email'},
 {id:'text',label:'Text'},{id:'video-call',label:'Video call'},
 {id:'in-person',label:'In person'},
];
/** Explicit vector artwork renders identically across Apple, Android and desktop,
 * unlike Unicode symbols that vary by system font. */
function ActivityMethodIcon({method}:{method:Method}){
 return <svg viewBox="0 0 24 24" width="21" height="21" fill="none"
   stroke="currentColor" strokeWidth="1.85" strokeLinecap="round"
   strokeLinejoin="round" aria-hidden="true">
  {method==='general'?<><rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/></>:
   method==='call'?<path d="M5 3h3l2.1 5.2-2.3 2.1a16 16 0 0 0 6 6l2.1-2.3L21 16v3.1a2 2 0 0 1-2.2 2C10.6 20.4 3.6 13.4 3 5.2A2 2 0 0 1 5 3Z"/>:
   method==='email'?<><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="m3.5 6 8.5 7 8.5-7"/></>:
   method==='text'?<path d="M20.5 16a3 3 0 0 1-3 3H9l-5.5 3V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v10ZM7 9h10M7 13h7"/>:
   method==='video-call'?<><rect x="2" y="5" width="15" height="14" rx="2"/><path d="m17 10 5-3v10l-5-3"/></>:
   <><rect x="3.5" y="2.5" width="17" height="19" rx="3.3"/>
    <circle cx="12" cy="9" r="3.1"/><path d="M6.5 18c.5-3 2.6-4.5 5.5-4.5s5 1.5 5.5 4.5"/></>}
 </svg>;
}
const tomorrowKey=()=>{
 const date=new Date();date.setDate(date.getDate()+1);return localDateKey(date);
};
const dateTimeLocal=()=>{
 const now=new Date();return localDateKey(now)+'T'+[now.getHours(),now.getMinutes()]
  .map(n=>String(n).padStart(2,'0')).join(':');
};
const primaryName=(associations:TaskAssociation[])=>{
 const person=associations.find(x=>x.type==='contact');
 return (person??associations[0])?.label?.replace(/^(Quote|Deal|Company|Person) · /,'');
};
interface ActivityLauncherProps {label?:string;compact?:boolean;tile?:boolean;headless?:boolean;}
/** Scope the form component by account so drafts cannot leak across company/user switches. */
export function QuickActivityLauncher(props:ActivityLauncherProps){
 const mode=useAuthStore(s=>s.mode),orgId=useAuthStore(s=>s.organizationId),
  userId=useAuthStore(s=>s.user?.id);
 const draftKey=draftStorageKey('activity',mode,orgId,userId);
 return <ActivityLauncherInner key={draftKey??'no-account'} {...props} draftKey={draftKey}/>;
}
function ActivityLauncherInner({label='Log Activity',compact=false,tile=false,headless=false,draftKey}:
 ActivityLauncherProps&{draftKey:string|null}){
 const mode=useAuthStore(s=>s.mode),role=useAuthStore(s=>s.teamRole);
 const department=useAuthStore(s=>s.teamDepartment);
 const currentUser=useAuthStore(s=>s.user?.id);
 const saved=useMemo(()=>readSavedDraft<ActivityDraft>(draftKey),[draftKey]);
 const [open,setOpen]=useState(()=>saved?.open??false);
 const [method,setMethod]=useState<Method>(()=>saved?.method??'general');
 const [createRequest,setCreateRequest]=useState<AssociationCreateRequest|null>(null);
 const [notes,setNotes]=useState(()=>saved?.notes??'');
 const [occurred,setOccurred]=useState(()=>saved?.occurred??dateTimeLocal());
 const [links,setLinks]=useState<TaskAssociation[]>(()=>saved?.links??[]);
 const [createFollowUp,setCreateFollowUp]=useState(()=>saved?.createFollowUp??false);
 const [followUpDate,setFollowUpDate]=useState(()=>saved?.followUpDate??tomorrowKey());
 const [followUpTitle,setFollowUpTitle]=useState<string|null>(()=>saved?.followUpTitle??null);
 const defaultFollowUpTitle=('Follow up · '+(primaryName(links)||'related record')).slice(0,180);
 const [workflowTaskId,setWorkflowTaskId]=useState<string|null>(()=>saved?.workflowTaskId??null);
 const [pendingActivityId,setPendingActivityId]=useState<string|null>(()=>saved?.pendingActivityId??null);
 const [error,setError]=useState('');
 const storedTaskScope=usePersonalTaskStore(s=>s.scope);
 const addTask=usePersonalTaskStore(s=>s.createTask);
 const completeTask=usePersonalTaskStore(s=>s.complete);
 const [saving,setSaving]=useState(false);
 const savingRef=useRef(false);
 const orgId=useAuthStore(s=>s.organizationId);
 useEffect(()=>{
  if(!draftKey)return;
  // Save even while hidden so a browser tab discard or automatic reload cannot lose the form.
  if(open||notes.trim()||links.length)
   writeSavedDraft(draftKey,{open,method,notes,occurred,links,createFollowUp,followUpDate,followUpTitle,workflowTaskId,pendingActivityId});
 },[draftKey,open,method,notes,occurred,links,createFollowUp,followUpDate,followUpTitle,workflowTaskId,pendingActivityId]);
 useEffect(()=>{
  // Only the single app-level headless editor handles global action requests.
  if(!headless)return;
  const openForDate=(event:Event)=>{
   const request=(event as CustomEvent<ActivityComposerRequest>).detail??{};
   const day=request.date;
   if(request.taskId){
    const tasks=usePersonalTaskStore.getState();
    const current=tasks.tasks.find(t=>t.id===request.taskId&&!t.deletedAt);
    if(tasks.scope!==taskScope(mode,orgId,currentUser)||!current||
       current.status==='completed'||current.status==='canceled'){
     setError('This task is no longer available for completion.');return;
    }
    if((notes.trim()||links.length||workflowTaskId)&&
      !window.confirm('Replace your unfinished Activity draft with this task-linked interaction?'))return;
    setPendingActivityId(null);
    setWorkflowTaskId(current.id);
    setMethod(taskActivityMethod(current));
    setLinks(normalizedTaskAssociations(current).filter(link=>link.type!=='notebook'));
    setNotes('');setOccurred(dateTimeLocal());
    setCreateFollowUp(Boolean(request.planFollowUp));setFollowUpDate(tomorrowKey());setFollowUpTitle(null);
    setError('');
   }else{
    // Normal Home/Calendar logging must never complete a previously selected task.
    if(request.associations?.length){
     if((notes.trim()||links.length||workflowTaskId||pendingActivityId)&&
      !window.confirm('Replace your unfinished Activity draft with this related-record interaction?'))return;
     setLinks(request.associations);setNotes('');setMethod('general');
     setCreateFollowUp(false);setFollowUpDate(tomorrowKey());setFollowUpTitle(null);
     setOccurred(dateTimeLocal());
     setPendingActivityId(null);
    }else if(workflowTaskId){
     if(!window.confirm('Start a separate Activity instead of finishing your task-linked draft?'))return;
     setPendingActivityId(null);setMethod('general');
    }
    // Just reopening a manual Activity keeps its pending retry ID.
    // Only a confirmed replacement starts a different recording attempt.
    setWorkflowTaskId(null);
    if(day&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&day<=localDateKey(new Date()))
      setOccurred(day+'T'+dateTimeLocal().slice(11));
   }
   setCreateRequest(null);setOpen(true);
  };
  window.addEventListener('salesshop:open-activity',openForDate);
  return()=>window.removeEventListener('salesshop:open-activity',openForDate);
 },[headless,mode,orgId,currentUser,notes,links,workflowTaskId,pendingActivityId]);
 const perspective=useRolePerspectiveStore(s=>s.activePerspective);
 const companies=useCrmStore(s=>s.companies),contacts=useCrmStore(s=>s.contacts);
 const projects=useCrmStore(s=>s.projects);
 const record=useCrmStore(s=>s.recordActivity);
 const loggedPendingActivity=useCrmStore(s=>Boolean(pendingActivityId&&
  s.activities.some(activity=>activity.id===pendingActivityId)));
 const quotes=useQuoteStore(s=>s.quotes);
 const crmHydrated=useCrmStore(s=>s.hydrated);
 const quoteHydrated=useQuoteStore(s=>s.hydrated);
 const verifiedTypes:AssociationVerifiedTypes={
  contact:crmHydrated,company:crmHydrated,project:crmHydrated,quote:quoteHydrated,
 };
 const permitted=!perspective&&(mode==='local'||canEditTeamArea(role,department,'crm'));
 const options=useMemo(()=>{
  return [
  ...contacts.map(c=>({key:'contact:'+c.id,
    linked:{type:'contact' as const,id:c.id,label:'Person · '+c.name},
    label:'Person · '+c.name})),
  ...companies.filter(c=>!isOurOrgCompany(c))
    .map(c=>({key:'company:'+c.id,linked:{type:'company' as const,id:c.id,label:'Company · '+c.name},label:'Company · '+c.name})),
  ...projects.map(d=>({key:'project:'+d.id,linked:{type:'project' as const,id:d.id,label:'Deal · '+d.name},label:'Deal · '+d.name})),
  ...quotes.filter(q=>!q.archivedAt&&(mode!=='cloud'||q.ownerUserId===currentUser))
    .map(q=>({key:'quote:'+q.id,linked:{type:'quote' as const,id:q.id,label:'Quote · '+q.title},label:'Quote · '+q.title})),
 ];},[contacts,companies,projects,quotes,mode,currentUser]);
 const close=()=>{setOpen(false);setError('');setCreateRequest(null);};
 useModalScrollLock(open&&permitted);
 const activityRef=useDismissibleLayer<HTMLFormElement>(open&&permitted,()=>{if(!saving)close();});
 const relatedPickerRef=useRef<AssociationPickerControls>(null);
 const closeCreator=()=>{
  setCreateRequest(null);
  relatedPickerRef.current?.focusSearch();
 };
 const discard=()=>{
  if(loggedPendingActivity&&!window.confirm('This Activity has already been logged. Discard the remaining follow-up draft? The logged Activity will remain in CRM.'))return;
  clearSavedDraft(draftKey);
  setMethod('general');setNotes('');setLinks([]);setOccurred(dateTimeLocal());
  setCreateFollowUp(false);setFollowUpDate(tomorrowKey());setFollowUpTitle(null);
  setWorkflowTaskId(null);setPendingActivityId(null);
  close();
 };
 const addLinks=(items:TaskAssociation[])=>{
  // The normalized columns keep the primary link of each kind, while metadata
  // retains every explicitly linked person, deal, company and quote.
  const seen=new Set<string>();
  setLinks(items.filter(link=>{
   const key=link.type+':'+link.id;
   if(seen.has(key))return false;
   seen.add(key);return true;
  }));
 };
 const submit=(event:FormEvent)=>{
  event.preventDefault();
  if(savingRef.current)return;
  setError('');
  if(!permitted)return setError('Your role cannot log shared CRM interactions.');
  // A logged Activity is immutable during retry. Its follow-up/completion
  // may proceed even if one of its historical links becomes unavailable.
  if(!loggedPendingActivity){
   const linkError=unavailableAssociationSaveError(
    unavailableTaskAssociations(links,options,verifiedTypes));
   if(linkError)return setError(linkError);
  }
  const person=primaryName(links);
  const fallback=method==='general'?'Activity':methods.find(x=>x.id===method)?.label||'Activity';
  if(!links.some(link=>link.type!=='notebook'))return setError('Link at least one person, company, deal, or quote.');
  const timestamp=new Date(occurred);
  if(!occurred||!Number.isFinite(timestamp.getTime()))return setError('Choose a valid date and time.');
  if(timestamp.getTime()>Date.now()+60000)return setError('Completed interactions cannot be dated in the future. Create a task or follow-up instead.');
  if(createFollowUp&&(!/^\d{4}-\d{2}-\d{2}$/.test(followUpDate)||followUpDate<localDateKey(new Date())))
   return setError('Choose today or a future date for the follow-up task.');
  if(createFollowUp&&!(followUpTitle??defaultFollowUpTitle).trim())
   return setError('Enter a title for the follow-up task.');
  if(createFollowUp&&storedTaskScope!==taskScope(mode,orgId,currentUser))
   return setError('Your personal tasks are still loading; please try saving again.');
  const privateScope=taskScope(mode,orgId,currentUser);
  const taskState=usePersonalTaskStore.getState();
  const workflowTask=workflowTaskId?taskState.tasks.find(t=>t.id===workflowTaskId&&!t.deletedAt):null;
  if(workflowTaskId&&(!workflowTask||taskState.scope!==privateScope||
    workflowTask.status==='completed'||workflowTask.status==='canceled'))
   return setError('The linked task has changed. Reopen its Quick View and try again.');
  const relations=activityRelationsWithContext(
    links.filter(link=>link.type!=='notebook').map(link=>({
      type:link.type as ActivityRelation['type'],id:link.id,label:link.label,
    })),contacts,projects,quotes);
  const primary=primaryActivityRelations(relations);
  const taskRelations:TaskAssociation[]=relations.map(link=>({
    ...link,label:link.label??(link.type==='contact'
      ?'Person · '+(contacts.find(x=>x.id===link.id)?.name??'Person')
      :link.type==='company'
      ?'Company · '+(companies.find(x=>x.id===link.id)?.name??'Company')
      :link.type==='project'
      ?'Deal · '+(projects.find(x=>x.id===link.id)?.name??'Deal')
      :'Quote · '+(quotes.find(x=>x.id===link.id)?.title??'Quote')),
  }));
  const activityId=activityAttemptId(workflowTaskId,privateScope,pendingActivityId);
  // Persist the attempt identity synchronously BEFORE the first CRM write.
  // A failure after recordActivity (for example creating a follow-up)
  // must not append a second Activity on retry or browser reload.
  if(pendingActivityId!==activityId){
   setPendingActivityId(activityId);
   writeSavedDraft(draftKey,{open:true,method,notes,occurred,links,createFollowUp,
    followUpDate,followUpTitle,workflowTaskId,pendingActivityId:activityId});
  }
  savingRef.current=true;
  setSaving(true);
  try{
  const loggedId=recordActivityOnce(activityId,useCrmStore.getState().activities,stableId=>
   record({id:stableId,
    type:'manual-touchpoint',summary:fallback+' with '+(person||'related record'),
    ...primary,
    occurredAt:timestamp.toISOString(),
    metadata:{source:'manual',interactionMethod:method,
     relatedRecords:relations,
     notes:notes.trim().slice(0,5000)||undefined}}));
  if(createFollowUp){
   const already=usePersonalTaskStore.getState().tasks.some(t=>
    !t.deletedAt&&t.sourceObjectId==='activity-followup:'+loggedId);
   if(!already){
   const created=addTask((followUpTitle??defaultFollowUpTitle).trim(),{
    type:'follow-up',dueDate:followUpDate,priority:'normal',status:'open',
    queue:'Follow-ups',associations:taskRelations,
    sourceObjectId:'activity-followup:'+loggedId,
    notes:'Follow-up from '+fallback.toLowerCase()+' on '+localDateKey(timestamp)+
     (notes.trim()?' · '+notes.trim().slice(0,300):''),
   });
   if(!created)throw new Error('Activity was logged, but the follow-up could not be created. Retry to finish safely.');
   }
  }
  if(workflowTaskId)completeTask(workflowTaskId);
  clearSavedDraft(draftKey);
  setMethod('general');setNotes('');setOccurred(dateTimeLocal());
  setCreateFollowUp(false);setFollowUpDate(tomorrowKey());setFollowUpTitle(null);
  setWorkflowTaskId(null);setPendingActivityId(null);setLinks([]);close();
  }catch(error){
   setError(error instanceof Error?error.message:'Could not finish this activity. Please retry.');
  }finally{savingRef.current=false;setSaving(false);}
 };
 if(!permitted)return null;
 return <>
  {!headless&&<button type="button" className={'sales-log-launcher'+(compact?' is-compact':'')+(tile?' is-tile':'')}
   onClick={()=>{setOpen(true);}}>
   {tile&&<span aria-hidden="true">◉</span>}{tile?<><strong>{label}</strong><small>Call, email or meeting</small></>:label}
  </button>}
  {open&&createPortal(<div className="sales-activity-backdrop ss-mobile-sheet-backdrop" onPointerDown={e=>{
    if(e.target===e.currentTarget)close();
   }}>
   <form ref={activityRef} role="dialog" aria-modal="true" aria-label="Log Activity"
    className="sales-activity-dialog ss-mobile-sheet" onSubmit={submit}>
    <MobileSheetHandle onClose={close} disabled={saving}/>
    <header><PreviewPanelHeading eyebrow="CRM · Completed interaction"
      title={workflowTaskId?'Log & complete task':'Log Activity'}/>
      <PreviewPanelClose onClose={close} label="Close Log Activity" initialFocus={false}/></header>
    <div className="sales-activity-form-body ss-mobile-sheet-body">
     {loggedPendingActivity&&<div className="sales-activity-recovery" role="status">
      <strong>Activity already logged</strong>
      <span>The interaction is saved in CRM. Retry to finish the remaining follow-up or Task completion; another Activity will not be created. To change logged details, edit the existing Activity from Records.</span>
     </div>}
     {workflowTaskId&&<p className="sales-activity-task-context">
      <strong>Task-linked interaction</strong>
      <span>Saving this Activity will mark the original task complete. Related records are prefilled; schedule another follow-up below if needed.</span>
     </p>}
     <div className="sales-activity-methods" role="group" aria-label="Interaction method">
      {methods.map(item=><button type="button" key={item.id} aria-pressed={method===item.id}
       data-dialog-initial-focus={method===item.id?true:undefined}
       onClick={()=>setMethod(item.id)} disabled={loggedPendingActivity}>
       <span className="sales-activity-method-icon"><ActivityMethodIcon method={item.id}/></span>
       {item.label}</button>)}
     </div>
     <label>When<input type="datetime-local" max={dateTimeLocal()} value={occurred} disabled={loggedPendingActivity}
      onChange={e=>setOccurred(e.target.value)} required/></label>
      {!loggedPendingActivity&&<>
       <TaskAssociationsField options={options} value={links} onChange={addLinks}
        hideTypeFilter controlsRef={relatedPickerRef} verifiedTypes={verifiedTypes} onCreateRequest={!saving&&crmHydrated&&!createRequest?setCreateRequest:undefined}/>
       {createRequest&&<ActivityRelatedQuickCreate disabled={saving}
        key={JSON.stringify(createRequest)} initialCreate={createRequest} onDismiss={closeCreator}
        onCreated={link=>addLinks([...links,link])}/>}
       {crmHydrated&&(mode==='local'||Boolean(orgId&&currentUser))&&!createRequest&&
        <ActivityLinkedDealEdit projects={projects} links={links} disabled={saving}/>}
      </>}
      {loggedPendingActivity&&<p className="sales-activity-note">
       Related records and the interaction are already saved. Complete or skip the pending follow-up below.
      </p>}
     <label>Notes (optional)
      <textarea value={notes} onChange={e=>setNotes(e.target.value)} disabled={loggedPendingActivity} rows={3}
       maxLength={5000} placeholder="Key details, questions, next steps…"/></label>
     <section className="sales-activity-follow-up">
      <label><input type="checkbox" checked={createFollowUp}
       onChange={e=>setCreateFollowUp(e.target.checked)}/>
       <span><strong>Create a follow-up task</strong>
        <small>Carry these same CRM links into a scheduled task.</small></span></label>
      {createFollowUp&&<>
       <label className="sales-activity-follow-date">Follow-up task title
        <input type="text" aria-label="Follow-up task title" value={followUpTitle??defaultFollowUpTitle}
         onChange={e=>setFollowUpTitle(e.target.value)} maxLength={180} required disabled={saving}/>
       </label>
       <label className="sales-activity-follow-date">
       Follow up on<input type="date" min={localDateKey(new Date())}
        value={followUpDate} onChange={e=>setFollowUpDate(e.target.value)} required/>
      </label></>}
     </section>
     <p className="sales-activity-note">Unsaved details are recovered on this device if SalesShop reloads. Creating a Person, Company, or Deal saves that CRM record even if the Activity is canceled. Logging an Activity doesn't send a message.</p>
     <RecordFormFeedback notice={error?{kind:'error',message:error}:saving?{kind:'saving',message:'Logging activity…'}:null}
       className="sales-activity-error"/>
    </div>
    <PreviewPanelActions className="ss-record-editor-actions ss-mobile-sheet-actions">
     <button type="button" onClick={discard} disabled={saving} title="Erase this unsaved activity draft">Discard draft</button>
     <button type="button" onClick={close} disabled={saving}>Close</button>
     <button type="submit" disabled={saving}>{saving?'Saving…':loggedPendingActivity?'Finish pending work':workflowTaskId?'Log & complete task':'Save activity'}</button>
    </PreviewPanelActions>
   </form>
  </div>,document.body)}
 </>;
}
