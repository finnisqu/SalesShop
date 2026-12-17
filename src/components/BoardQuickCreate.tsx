import {RecordCreateMoreButton} from './RecordCreateMoreButton';
import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {useModalScrollLock} from '../lib/useModalScrollLock';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import {MobileSheetHandle} from './MobileSheetHandle';
import {UnifiedRecordPicker} from './UnifiedRecordPicker';
import {useCrmStore} from '../store/crmStore';
import {useNavigationStore} from '../store/navigationStore';
import {isOurOrgCompany} from '../services/ourOrganizationDirectory';
import {isOurCompany} from '../services/companyRelationship';
import {recordNameKey} from '../services/recordNameKey';
import {PROJECT_STAGES,DEAL_PIPELINES,dealPipelineLabel,type ProjectStage,type DealPipeline,type DealPipelineFilter} from '../types/crm';
import {DealAssigneeSelect} from '../services/dealAssignees';
import {useAuthStore} from '../store/authStore';
import {createPortal} from 'react-dom';
import './board-quick-create-mobile.css';

export interface BoardDealCreateDetails{
 companyId?:string;newCompanyName?:string;personIds:string[];newPeopleNames:string[];dueDate?:string;
 stage?:ProjectStage;pipeline?:DealPipeline|'unassigned';amount?:number;assignedUserId?:string;
}
/** A Deal may be created before an optional Company/Person link fails. Keep
 * that record's ID so the UI cannot accidentally create a duplicate on retry. */
export interface BoardPartialCreate{
 id:string;warning:string;
}
type BoardCreateOutcome=string|null|undefined|BoardPartialCreate;
/** Name-first Board creation with optional details; navigation only for
 * explicit recovery of a record already created with partial links. */
export function BoardQuickCreate({kind,onCreate,initialPipeline,hideLauncher=false,launchEvent}:{
  kind:'Deal'|'Company'|'Account';
  onCreate:(name:string,details?:BoardDealCreateDetails)=>BoardCreateOutcome|Promise<BoardCreateOutcome>;
  initialPipeline?:DealPipelineFilter;
  hideLauncher?:boolean;launchEvent?:string;
}) {
  const companies=useCrmStore(state=>state.companies);
  const people=useCrmStore(state=>state.contacts);
  const [open,setOpen]=useState(false);
  // Embedded Board creation is triggered from the shared Records header.
  useEffect(()=>{
   if(!launchEvent)return;
   const handler=()=>{setError('');setPendingCreated(null);setOpen(true);};
   window.addEventListener(launchEvent,handler);
   return()=>window.removeEventListener(launchEvent,handler);
  },[launchEvent]);
  const [more,setMore]=useState(false),[saving,setSaving]=useState(false);
  const [companyId,setCompanyId]=useState(''),[newCompanyName,setNewCompanyName]=useState('');
  const [personIds,setPersonIds]=useState<string[]>([]),[newPeopleNames,setNewPeopleNames]=useState<string[]>([]);
  const [dueDate,setDueDate]=useState('');
  const [stage,setStage]=useState<ProjectStage>('Discovery');
  const [pipeline,setPipeline]=useState<DealPipeline|'unassigned'|''>('');
  const [amount,setAmount]=useState('');
  // null inherits the creator, whereas '' intentionally leaves the Deal unassigned.
  const [assignedUserId,setAssignedUserId]=useState<string|null>(null);
  const authMode=useAuthStore(state=>state.mode);
  const authUserId=useAuthStore(state=>state.user?.id);
  const [name,setName]=useState('');
  const [error,setError]=useState('');
  const [pendingCreated,setPendingCreated]=useState<string|null>(null);
  const formLocked=saving||Boolean(pendingCreated);
  const openProject=useNavigationStore(state=>state.openProject);
  const openCompany=useNavigationStore(state=>state.openCompany);
  const savingRef=useRef(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const inputId=useId();
  const detailsId=useId();
  const reset=()=>{
    setOpen(false);setName('');setError('');setMore(false);
    setCompanyId('');setNewCompanyName('');setPersonIds([]);setNewPeopleNames([]);setDueDate('');
    setStage('Discovery');setPipeline('');setAmount('');setAssignedUserId(null);
    setPendingCreated(null);
    if(hideLauncher)document.querySelector<HTMLButtonElement>('.connections-board-header-create')?.focus();
    else trigger.current?.focus();
  };
  const close=()=>{if(!savingRef.current)reset();};
  const openPendingCreated=()=>{
    if(!pendingCreated)return;
    const id=pendingCreated;
    reset();
    if(kind==='Deal')openProject(id);
    else openCompany(id);
  };
  useModalScrollLock(open);
  const sheetRef=useDismissibleLayer<HTMLFormElement>(open,close);
  const submit=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();
    const clean=name.trim();if(!clean||savingRef.current||pendingCreated)return;
    // Do not create any record when the optional value is invalid.
    const amountValue=amount.trim()?Number(amount):undefined;
    if(kind==='Deal'&&amountValue!==undefined&&
      (!Number.isFinite(amountValue)||amountValue<0)){
      setError('Deal value must be a nonnegative number.');return;
    }
    // Block a second Enter or click before React paints the disabled button.
    savingRef.current=true;setSaving(true);setError('');
    try{
      // Collapsing the disclosure only hides fields. It never clears the draft.
      const hasOptionalDetails=more||Boolean(companyId||newCompanyName||personIds.length||
        newPeopleNames.length||dueDate||stage!=='Discovery'||pipeline||amountValue!==undefined||assignedUserId!==null);
      const details:BoardDealCreateDetails={
        ...(companyId?{companyId}:{}),...(newCompanyName?{newCompanyName}:{}),
        personIds,newPeopleNames,...(dueDate?{dueDate}:{}),
        ...(hasOptionalDetails?{stage,...(pipeline?{pipeline}:{}),
          ...(amountValue!==undefined?{amount:amountValue}:{}),
          ...(assignedUserId!==null?{assignedUserId}:{}),
        }:{}),
      };
      const result=await onCreate(clean,kind==='Deal'&&hasOptionalDetails?details:undefined);
      if(!result){setError('This name could not be saved. Check for duplicates and try again.');return;}
      if(typeof result==='object'){
        setPendingCreated(result.id);
        setError(result.warning);
        return;
      }
      reset();
    }catch(reason){setError(reason instanceof Error?reason.message:'Unable to create the record.');}
    finally{savingRef.current=false;setSaving(false);}
  };
  return <>
    {!hideLauncher&&<button type="button" ref={trigger} className="board-add-button"
      aria-haspopup="dialog" aria-expanded={open}
      onClick={()=>{setError('');setPendingCreated(null);setOpen(true);}}>+ {kind}</button>}
    {open&&createPortal(
      <div className="board-create-backdrop ss-mobile-sheet-backdrop" onPointerDown={event=>{
        if(event.target===event.currentTarget)close();
      }}>
        <form ref={sheetRef} className="board-create-sheet ss-mobile-sheet" role="dialog" aria-modal="true"
          aria-label={'Quick create '+kind.toLowerCase()} onSubmit={event=>void submit(event)} aria-busy={saving}>
          <MobileSheetHandle onClose={close} disabled={saving}/>
          <header>
            <div><small>BOARD · QUICK CREATE</small><h2>New {kind.toLowerCase()}</h2></div>
            <button type="button" onClick={close} disabled={saving} aria-label="Close quick create"
              autoFocus={typeof window!=='undefined'&&window.matchMedia('(max-width:760px)').matches}>×</button>
          </header>
          <div className="board-create-fields ss-mobile-sheet-body">
            <label htmlFor={inputId}>{kind} name</label>
            <input id={inputId} className="board-create-name-input" disabled={formLocked}
              autoFocus={typeof window!=='undefined'&&window.matchMedia('(min-width:761px)').matches}
              data-dialog-initial-focus={typeof window!=='undefined'&&window.matchMedia('(min-width:761px)').matches?true:undefined}
              required value={name}
              onChange={event=>{setName(event.target.value);setError('');}}
              maxLength={180} placeholder={kind==='Deal'?'Name of the opportunity':'Company or account name'}/>
            {kind==='Deal'&&more&&<div id={detailsId} className="board-create-details" role="group" aria-label="New deal details">
                <div className="board-create-related">
                  <strong>Company (optional)</strong>
                  <UnifiedRecordPicker kind="Company"
                    field={{label:'Company (optional)',
                      selected:newCompanyName||companies.find(c=>c.id===companyId)?.name,
                      onClear:()=>{setCompanyId('');setNewCompanyName('');}}}
                    disabled={formLocked}
                    items={companies.filter(c=>!isOurOrgCompany(c)&&!isOurCompany(c))
                      .map(c=>({id:c.id,name:c.name,detail:c.aliases?.join(', ')}))}
                    onLink={id=>{setCompanyId(id);setNewCompanyName('');}}
                    onCreate={value=>{setCompanyId('');setNewCompanyName(value.trim());}}
                    helper="New Companies are created only after saving the Deal."/>
                  {newCompanyName&&<small>New company, not saved yet.</small>}
                </div>
                <div className="board-create-related">
                  <strong>People</strong>
                  <div className="board-create-chips">
                    {personIds.map(id=><button key={id} type="button" disabled={formLocked}
                      onClick={()=>setPersonIds(ids=>ids.filter(item=>item!==id))}>
                      {people.find(p=>p.id===id)?.name||'Person'} ×</button>)}
                    {newPeopleNames.map(name=><button key={name} type="button" disabled={formLocked}
                      onClick={()=>setNewPeopleNames(names=>names.filter(n=>n!==name))}>
                      New · {name} ×</button>)}
                  </div>
                  <UnifiedRecordPicker kind="Person" presentation="popover" triggerLabel="Search or create Person"
                    disabled={formLocked}
                    items={people.map(p=>({id:p.id,name:p.name,
                      detail:personIds.includes(p.id)?'Already selected':p.email||p.title}))}
                    onLink={id=>setPersonIds(ids=>ids.includes(id)?ids:[...ids,id])}
                    onCreate={value=>{
                      const clean=value.trim();
                      const existing=people.find(p=>recordNameKey(p.name)===recordNameKey(clean));
                      if(existing)
                        throw new Error(personIds.includes(existing.id)
                          ?'This Person is already selected.'
                          :'This Person already exists. Select them above.');
                      if(newPeopleNames.some(n=>recordNameKey(n)===recordNameKey(clean)))
                        throw new Error('This Person is already in the pending selection.');
                      setNewPeopleNames(names=>[...names,clean]);
                    }}
                    helper="Select multiple People. New People are created only when you save."/>
                </div>
                <div className="board-create-extra-grid">
                  <label>Deal stage
                    <select value={stage} disabled={formLocked} aria-label="New Deal stage"
                      onChange={event=>setStage(event.target.value as ProjectStage)}>
                      {PROJECT_STAGES.slice(0,3).map(item=><option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label>Pipeline
                    <select value={pipeline} disabled={formLocked} aria-label="New Deal pipeline"
                      onChange={event=>setPipeline(event.target.value as DealPipeline|'unassigned'|'')}>
                      <option value="">Use Board pipeline ({dealPipelineLabel(initialPipeline)})</option>
                      <option value="unassigned">Unassigned</option>
                      {DEAL_PIPELINES.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
                    </select>
                  </label>
                  <label>Estimated Deal value ($)
                    <input type="number" min="0" step="0.01" value={amount} disabled={formLocked}
                      aria-label="New Deal estimated value" placeholder="Optional"
                      onChange={event=>setAmount(event.target.value)}/>
                  </label>
                  <label>Bid due date
                    <input type="date" id={inputId+'-date'} value={dueDate}
                      disabled={formLocked} onChange={event=>setDueDate(event.target.value)}/>
                  </label>
                </div>
                <div className="board-create-related">
                  <strong>Assigned salesperson</strong>
                  <DealAssigneeSelect value={assignedUserId??(authMode==='cloud'?authUserId??'':'')}
                    onChange={setAssignedUserId} disabled={formLocked}/>
                  <small>Choose a salesperson before saving. Submission tasks follow the Deal assignment.</small>
                </div>
              </div>}
            {error&&<p role="alert" className="board-create-error">{error}</p>}
          </div>
          <footer className="ss-mobile-sheet-actions">
            {kind==='Deal'&&!pendingCreated&&<RecordCreateMoreButton className="board-create-more"
              expanded={more} detailsId={detailsId} disabled={formLocked}
              onToggle={()=>setMore(value=>!value)}/>}
            <button type="button" onClick={close} disabled={saving}>Cancel</button>
            {pendingCreated?
              <button type="button" className="is-primary" onClick={openPendingCreated}>
                Open created {kind.toLowerCase()}
              </button>:
              <button type="submit" className="is-primary" disabled={!name.trim()||saving}>
                {saving?'Creating…':'Create '+kind.toLowerCase()}
              </button>}
          </footer>
        </form>
      </div>,document.body)}
  </>;
}
