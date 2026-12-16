import {useId,useRef,useState} from 'react';
import {useCrmStore} from '../store/crmStore';
import type {TaskAssociation} from '../store/personalTaskStore';
import {isOurOrgCompany} from '../services/ourOrganizationDirectory';
import {companyRelationshipPatch,isInternalCrmAlias,type EditableCompanyRelationship} from '../services/companyRelationship';
import {companyIdentityMatches,normalizeCompanyIdentity} from '../services/crmIdentity';
import {DEAL_PIPELINES,normalizeDealPipeline,type DealPipeline} from '../types/crm';
import {validActionDate} from '../services/projectActions';
import {recordEmailError} from './RecordFormFeedback';
import {UnifiedRecordPicker} from './UnifiedRecordPicker';
import {recordNameKey} from '../services/recordNameKey';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';
import {Button} from '../design-system/components/Button';
import {stageActivityCompanyName,resolveActivityCompanyStage} from '../services/activityCompanyStage351c';
import '../activity-related-create.css';

import type {AssociationCreateRequest} from './TaskAssociationsField';
type Kind=AssociationCreateRequest['kind'];
/** Inline creation within an activity form; no navigation and no nested form. */
export function ActivityRelatedQuickCreate({onCreated,disabled=false,contextLabel='Activity',initialCreate,onDismiss}:{
 onCreated:(link:TaskAssociation)=>void;disabled?:boolean;contextLabel?:'Activity'|'Task';
 initialCreate?:AssociationCreateRequest;onDismiss?:()=>void;
}){
 const [kind,setKind]=useState<Kind|null>(initialCreate?.kind??null);
 const [name,setName]=useState(initialCreate?.name??'');
 const [email,setEmail]=useState('');
 const [phone,setPhone]=useState('');
 const [title,setTitle]=useState('');
 const [companyId,setCompanyId]=useState('');
 const [stagedCompanyName,setStagedCompanyName]=useState('');
 const [createdCompanyId,setCreatedCompanyId]=useState<string|null>(null);
 const [error,setError]=useState('');
 const [more,setMore]=useState(false);
 const [dueDate,setDueDate]=useState('');
 const [pipeline,setPipeline]=useState<DealPipeline|''>('');
 const [nextAction,setNextAction]=useState('');
 const [relationship,setRelationship]=useState<EditableCompanyRelationship>('prospect');
 const [alias,setAlias]=useState('');
 const detailsId=useId();
 const pendingRef=useRef(false);
 const actionsRef=useRef<HTMLDivElement>(null);
 const close=()=>{
  if(!kind)return;
  setKind(null);
  if(initialCreate){onDismiss?.();return;}
  actionsRef.current?.querySelector<HTMLButtonElement>('[data-create-kind="'+kind+'"]')?.focus();
 };
 const companies=useCrmStore(s=>s.companies);
 const people=useCrmStore(s=>s.contacts);
 const deals=useCrmStore(s=>s.projects);
 const resolveCompany=useCrmStore(s=>s.resolveCompany);
 const updateCompany=useCrmStore(s=>s.updateCompany);
 const createContact=useCrmStore(s=>s.createContact);
 const createDeal=useCrmStore(s=>s.createProject);
 const relinkDealCompany=useCrmStore(s=>s.relinkProjectCompany);
 const availableCompanies=companies.filter(c=>!isOurOrgCompany(c)).slice()
  .sort((a,b)=>a.name.localeCompare(b.name));
 const choose=(next:Kind)=>{setKind(next);setName('');setEmail('');setPhone('');
  setTitle('');setCompanyId('');setStagedCompanyName('');setCreatedCompanyId(null);setError('');
  setMore(false);setDueDate('');setPipeline('');setNextAction('');setRelationship('prospect');setAlias('');
 };
 const createCompanyWhileLogging=(raw:string)=>{
  // The nested Company picker stages a name only. Closing the Activity
  // form or switching record type must not leave an unused Company behind.
  const clean=stageActivityCompanyName(raw,useCrmStore.getState().companies);
  setStagedCompanyName(clean);
  setCompanyId('');setCreatedCompanyId(null);
 };
 const resolveSelectedCompany=()=>{
  return resolveActivityCompanyStage({companyId,stagedCompanyName},{
   companies:()=>useCrmStore.getState().companies,
   resolveCompany:name=>resolveCompany(name,'customer'),
   onCreated:id=>{
    // Keep the resolved Company even if an optional classification or
    // subsequent Person/Deal save fails. Retrying never duplicates it.
    setCompanyId(id);setStagedCompanyName('');setCreatedCompanyId(id);
   },
   classifyNewCompany:id=>{
    const created=useCrmStore.getState().companies.find(c=>c.id===id);
    if(created)updateCompany(id,companyRelationshipPatch(created,'prospect'));
   },
  });
 };
 const submit=()=>{
  // This component lives inside the activity form. Never submit that form.
  if(disabled||!kind||pendingRef.current)return;
  pendingRef.current=true;
  const clean=name.trim();
  if(!clean){setError('Enter a name to create this record.');pendingRef.current=false;return;}
  setError('');
  try{
   let id:string|undefined|null;
   let link:TaskAssociation;
   if(kind==='company'){
    const existing=useCrmStore.getState().companies;
    if(existing.some(c=>recordNameKey(c.name)===recordNameKey(clean))||companyIdentityMatches(existing,clean).length){
     setError('That company already exists. Find and link it above.');return;
    }
    const alternate=alias.trim();
    if(alternate&&(isInternalCrmAlias(alternate.toLowerCase())||
        !normalizeCompanyIdentity(alternate)||companyIdentityMatches(existing,alternate).length)){
     setMore(true);setError('Enter an alternate name not already attached to a Company.');return;
    }
    const existingIds=new Set(existing.map(c=>c.id));
    id=resolveCompany(clean,relationship==='partner'?'non-customer':'customer');
    if(!id)throw new Error('Could not create the company.');
    if(!existingIds.has(id))
      updateCompany(id,companyRelationshipPatch({aliases:alternate?[alternate]:[]},relationship));
    link={type:'company',id,label:'Company · '+clean};
   }else if(kind==='person'){
    const emailIssue=recordEmailError(email);
    if(emailIssue){setMore(true);setError(emailIssue);return;}
    if(people.some(p=>(email.trim()&&p.email?.toLowerCase()===email.trim().toLowerCase())||
      (recordNameKey(p.name)===recordNameKey(clean)&&!stagedCompanyName&&
       (p.companyId??'')===companyId))){
     setError('That person may already exist. Find and link their record above.');return;
    }
    const resolvedCompanyId=resolveSelectedCompany();
    id=createContact({name:clean,email:email.trim(),phone:phone.trim(),title:title.trim(),
      companyId:resolvedCompanyId,source:'manual'});
    if(!id)throw new Error('Could not create the person.');
    link={type:'contact',id,label:'Person · '+clean};
   }else{
    if(!validActionDate(dueDate)){setMore(true);setError('Enter a valid bid due date.');return;}
    if(deals.some(d=>recordNameKey(d.name)===recordNameKey(clean)&&
      (d.companyId??'')===companyId)){
     setError('That Deal already exists. Find and link it above.');return;
    }
    const resolvedCompanyId=resolveSelectedCompany();
    id=createDeal(clean,'Discovery',{dueDate,pipeline:normalizeDealPipeline(pipeline),nextAction});
    if(!id)throw new Error('Could not create the Deal.');
    if(resolvedCompanyId)relinkDealCompany(id,resolvedCompanyId);
    link={type:'project',id,label:'Deal · '+clean};
   }
   onCreated(link);
   close();
  }catch(reason){setError(reason instanceof Error?reason.message:'Could not create this record.');}
  finally{pendingRef.current=false;}
 };
 return <div className="activity-related-quick-create">
  {!initialCreate&&<div className="activity-related-quick-actions" ref={actionsRef}>
   <span>{contextLabel==='Task'?'Create for Task':'Create while logging'}</span>
   {(['company','person','deal'] as const).map(option=><button type="button" key={option}
    disabled={disabled} data-create-kind={option} aria-pressed={kind===option}
    onPointerDown={preserveTextFocusOnPointerDown}
    onClick={()=>kind===option?setKind(null):choose(option)}>+ {option==='person'?'Person':option==='deal'?'Deal':'Company'}</button>)}
  </div>}
  {kind&&<div key={kind} className="activity-related-quick-fields" data-create-kind={kind} role="group"
    aria-label={'Create new '+kind+' while logging'} data-activity-inline-creator={initialCreate?true:undefined}
    onKeyDown={event=>{
      if(initialCreate&&event.key==='Escape'&&!event.defaultPrevented){
        event.preventDefault();event.stopPropagation();close();return;
      }
      if(event.key==='Enter'&&event.target instanceof HTMLInputElement&&
         !event.target.closest('.ss-unified-record-picker')){
        event.preventDefault();event.stopPropagation();
        if(event.target.type!=='date')submit();
      }
    }}>
    <label>{kind==='person'?'Full name':kind==='deal'?'Deal name':'Company name'}
     <input autoFocus value={name} maxLength={180} disabled={disabled}
      onChange={e=>setName(e.target.value)}/></label>
    {kind!=='company'&&<div className="activity-related-company-picker" data-company-selected={Boolean(companyId||stagedCompanyName)} role="group"
      aria-label="Company for new record">
      <strong>Company (optional)</strong>
      <div className="ss-record-association-current">
       <span>{stagedCompanyName?'New Company (not yet saved) · '+stagedCompanyName:companyId
         ?availableCompanies.find(c=>c.id===companyId)?.name??'Selected company'
         :'Unassigned'}</span>
       {(companyId||stagedCompanyName)&&<button type="button" disabled={disabled}
        onClick={()=>{setCompanyId('');setStagedCompanyName('');setCreatedCompanyId(null);}}>Clear</button>}
      </div>
      <UnifiedRecordPicker kind="Company" presentation="popover" disabled={disabled}
       triggerLabel={companyId||stagedCompanyName?'Change company':'Find company'}
       items={availableCompanies.map(c=>({id:c.id,name:c.name}))}
       onLink={id=>{setCompanyId(id);setStagedCompanyName('');setCreatedCompanyId(null);}}
       onCreate={createCompanyWhileLogging}
       helper="Find a Company or stage a new one. A new Company is only created when you save the Person or Deal."/>
      {stagedCompanyName&&<small className="activity-related-company-created">
        Not saved yet. Canceling this {contextLabel} will not create the Company.
       </small>}
      {createdCompanyId&&createdCompanyId===companyId&&<small className="activity-related-company-created">
        Company saved. If the {kind} could not be created, retrying uses this Company.
       </small>}
     </div>}
    <div className="activity-related-quick-buttons">
     <Button size="compact" variant="secondary" className="activity-related-more"
      aria-expanded={more} aria-controls={more?detailsId:undefined}
      onPointerDown={preserveTextFocusOnPointerDown} disabled={disabled}
      onClick={()=>setMore(value=>!value)}>
      More details <span aria-hidden="true">{more?'⌄':'⌃'}</span>
     </Button>
     {more&&<div className="activity-related-details" id={detailsId} role="group"
       aria-label={'Optional '+kind+' details'}>
      {kind==='deal'&&<>
       <label>Bid due date<input type="date" value={dueDate} disabled={disabled}
        onChange={e=>setDueDate(e.target.value)}/></label>
       <label>Pipeline<select value={pipeline} disabled={disabled}
        onChange={e=>setPipeline(normalizeDealPipeline(e.target.value)??'')}>
        <option value="">Unassigned</option>
        {DEAL_PIPELINES.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
       </select></label>
       <label className="activity-related-details-wide">Next action<input value={nextAction} maxLength={240}
        placeholder="e.g. Send pricing to Aaron" disabled={disabled} onChange={e=>setNextAction(e.target.value)}/></label>
       <small className="activity-related-details-wide">Setting a bid due date uses the Deal’s usual submission reminder.</small>
      </>}
      {kind==='person'&&<>
       <label className="activity-related-details-wide">Title / role<input value={title} maxLength={120}
        disabled={disabled} onChange={e=>setTitle(e.target.value)}/></label>
       <label>Email<input type="email" value={email} maxLength={254} disabled={disabled}
        onChange={e=>setEmail(e.target.value)}/></label>
       <label>Phone<input type="tel" value={phone} maxLength={60} disabled={disabled}
        onChange={e=>setPhone(e.target.value)}/></label>
      </>}
      {kind==='company'&&<>
       <label>Relationship<select value={relationship} disabled={disabled}
        onChange={e=>setRelationship(e.target.value as EditableCompanyRelationship)}>
        <option value="prospect">Prospect</option><option value="customer">Customer</option>
        <option value="partner">Partner / other</option>
       </select></label>
       <label>Alternate name<input value={alias} maxLength={180} disabled={disabled}
        onChange={e=>setAlias(e.target.value)}/></label>
      </>}
     </div>}
     {error&&<p role="alert" className="activity-related-quick-error">{error}</p>}
     <Button variant="secondary" className="activity-related-quick-cancel" onPointerDown={preserveTextFocusOnPointerDown}
      onClick={close} disabled={disabled}>Cancel</Button>
     <Button variant="primary" className="activity-related-quick-submit" disabled={disabled||!name.trim()}
      onPointerDown={preserveTextFocusOnPointerDown} onClick={submit}>Create &amp; link {kind}</Button>
    </div>
  </div>}
 </div>;
}
