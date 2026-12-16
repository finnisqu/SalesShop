import {useId,useRef,useState} from 'react';
import {useAuthStore} from '../store/authStore';
import {useCrmStore} from '../store/crmStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import type {TaskAssociation} from '../store/personalTaskStore';
import {canEditTeamArea} from '../services/teamDepartments';
import {validActionDate} from '../services/projectActions';
import type {Project} from '../types/crm';
import {Button} from '../design-system/components/Button';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';

const fields={dueDate:'Bid due date',nextAction:'Next action'} as const;
type Field=keyof typeof fields;
const dateDisplay=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const currentDisplay=(field:Field,value:string)=>{
 if(!value)return 'Not set';
 if(field!=='dueDate')return value;
 const date=new Date(value+'T00:00:00Z');
 return Number.isNaN(date.getTime())?value:dateDisplay.format(date);
};
type Draft={field:Field;original:string;value:string;dealId:string};
type EditScope={mode:string;userId?:string;organizationId:string|null};
const isEditable=(a:ReturnType<typeof useAuthStore.getState>)=>
 !useRolePerspectiveStore.getState().activePerspective&&(a.mode==='local'||
  (a.mode==='cloud'&&Boolean(a.organizationId&&a.user?.id&&canEditTeamArea(a.teamRole,a.teamDepartment,'crm'))));

/** A deliberate CRM save, separate from the unsaved activity and its notes. */
export function ActivityLinkedDealEdit({projects,links,disabled}:{
 projects:Project[];links:TaskAssociation[];disabled:boolean;
}){
 const [open,setOpen]=useState(false),[dealId,setDealId]=useState('');
 const [draft,setDraft]=useState<Draft|null>(null),[error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [scopeAtOpen,setScopeAtOpen]=useState<EditScope|null>(null);
 const toggleRef=useRef<HTMLButtonElement>(null);
 const dealRef=useRef<HTMLSelectElement>(null);
 const regionId=useId();
 const deals=projects.filter(deal=>links.some(link=>link.type==='project'&&link.id===deal.id));
 const selected=deals.find(deal=>deal.id===dealId);
 const close=()=>{
  setOpen(false);setDealId('');setDraft(null);setError('');setScopeAtOpen(null);
  requestAnimationFrame(()=>toggleRef.current?.focus({preventScroll:true}));
 };
 function save(){
  const auth=useAuthStore.getState();
  if(disabled||!draft||!selected||draft.dealId!==selected.id||!scopeAtOpen||!isEditable(auth)||
     scopeAtOpen.mode!==auth.mode||scopeAtOpen.userId!==auth.user?.id||
     scopeAtOpen.organizationId!==auth.organizationId){
   setError('This Deal is no longer editable. Reopen the editor in your current workspace.');return;
  }
  const crm=useCrmStore.getState();
  const latest=crm.projects.find(project=>project.id===draft.dealId);
  if(!crm.hydrated||!latest){setError('This Deal is no longer available.');return;}
  if((latest[draft.field]??'')!==draft.original){
   setError('This property changed while you were editing. Reopen the field to see its latest value.');return;
  }
  const value=draft.value.trim();
  if(draft.field==='dueDate'&&value&&!validActionDate(value)){
   setError('Enter a valid bid due date.');return;
  }
  if(value===draft.original)return;
  try{
   crm.updateProject(latest.id,draft.field==='dueDate'?{dueDate:value||undefined}:{nextAction:value||undefined});
   setNotice(fields[draft.field]+' updated for '+latest.name+'.');
   close();
  }catch(e){setError(e instanceof Error?e.message:'Could not update the Deal.');}
 }
 if(!deals.length)return null;
 const changed=Boolean(draft&&draft.value.trim()!==draft.original);
 return <div className="sales-activity-linked-edit">
  <Button ref={toggleRef} type="button" size="compact" variant="secondary" className="sales-activity-linked-edit-toggle"
   onPointerDown={preserveTextFocusOnPointerDown} aria-expanded={open} aria-controls={open?regionId:undefined} disabled={disabled} onClick={()=>{
    if(open){close();return;}
    setNotice('');setDealId(deals.length===1?deals[0].id:'');
    const auth=useAuthStore.getState();
    setScopeAtOpen({mode:auth.mode,userId:auth.user?.id,organizationId:auth.organizationId});setOpen(true);
    requestAnimationFrame(()=>dealRef.current?.focus({preventScroll:true}));
   }}>Edit linked Deal</Button>
  {open&&<div id={regionId} className="sales-activity-linked-edit-fields" role="group" aria-label="Edit linked Deal" data-activity-linked-editor="true"
   onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
    if(e.key==='Enter'&&e.target instanceof HTMLInputElement){e.preventDefault();e.stopPropagation();}
   }}>
   <label>Related Deal
    <select ref={dealRef} value={selected?.id??''} disabled={disabled} onChange={e=>{
     setDealId(e.target.value);setDraft(null);setError('');
    }}>
     <option value="">Choose a Deal</option>
     {deals.map(deal=><option value={deal.id} key={deal.id}>{deal.name}</option>)}
    </select>
   </label>
   {selected&&<label>Property to edit
    <select value={draft?.field??''} disabled={disabled} onChange={e=>{
     const field=e.target.value as Field;
     const original=selected[field]??'';
     setDraft(field?{field,original,value:original,dealId:selected.id}:null);setError('');
    }}>
     <option value="">Choose a property</option>
     {Object.entries(fields).map(([value,label])=><option value={value} key={value}>{label}</option>)}
    </select>
   </label>}
   {draft&&selected?.id===draft.dealId&&<>
    <small>Current: {currentDisplay(draft.field,draft.original)}</small>
    <label>{draft.field==='dueDate'?'New bid due date':'New next action'}
     <input type={draft.field==='dueDate'?'date':'text'} value={draft.value} disabled={disabled}
      maxLength={draft.field==='nextAction'?300:undefined} aria-describedby={regionId+'-hint'}
      onChange={e=>setDraft({...draft,value:e.target.value})}/>
    </label>
   </>}
   <small id={regionId+'-hint'}>Saves to the Deal without saving the activity.</small>
   {error&&<small role="alert">{error}</small>}
   <div className="sales-activity-linked-edit-actions">
    <Button type="button" size="compact" variant="secondary" onPointerDown={preserveTextFocusOnPointerDown} onClick={close}>Cancel edit</Button>
    <Button type="button" size="compact" variant="primary" disabled={disabled||!selected||!changed}
     onPointerDown={preserveTextFocusOnPointerDown} onClick={save}>Save Deal change</Button>
   </div>
  </div>}
  {notice&&<small role="status">{notice}</small>}
 </div>;
}
