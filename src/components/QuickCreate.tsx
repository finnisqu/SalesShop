import { useId, useRef, useState, type FormEvent } from 'react';
import {useModalScrollLock} from '../lib/useModalScrollLock';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import {MobileSheetHandle} from './MobileSheetHandle';
import { createPortal } from 'react-dom';
import { useCrmStore } from '../store/crmStore';
import { useNavigationStore } from '../store/navigationStore';
import { useNotebookStore } from '../store/notebookStore';
import {requestTaskModal} from './TaskModalHost';
import {openGuidedQuoteCreation} from '../services/quoteCreationNavigation';
import {ExternalQuoteBackfillDialog} from './ExternalQuoteBackfillDialog';
import {useAuthStore} from '../store/authStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {canEditTeamArea} from '../services/teamDepartments';
import {openActivityComposer} from '../services/taskActivityWorkflow';
import type {TaskAssociation} from '../store/personalTaskStore';
import {useDealPeopleStore,dealPeopleScope} from '../store/dealPeopleStore';
import {setNotebookRelatedRecord} from '../services/notebookProjectContext';
import {recordNameKey} from '../services/recordNameKey';
import {emptyRecordCreateDetails,RecordCreateDetailsFields} from './RecordCreateDetails';
import {companyIdentityMatches,normalizeCompanyIdentity} from '../services/crmIdentity';
import {companyRelationshipPatch,isInternalCrmAlias} from '../services/companyRelationship';
import {normalizeDealPipeline} from '../types/crm';
import {validActionDate} from '../services/projectActions';
import {recordEmailError} from './RecordFormFeedback';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';

export type RecordCreateContext={kind:'company'|'person'|'deal';id:string;name:string};
type NamedCreateMode = 'project' | 'account' | 'person' | null;
export function contextTaskAssociation(context:RecordCreateContext):TaskAssociation{
  const type=context.kind==='deal'?'project':context.kind==='person'?'contact':'company';
  return {type,id:context.id,label:(context.kind==='deal'?'Deal':context.kind==='person'?'Person':'Company')+' · '+context.name};
}
type QuickCreateGlyph = 'quote'|'external'|'task'|'activity'|'deal'|'account'|'person'|'notebook';
function CreateGlyph({kind}:{kind:QuickCreateGlyph}){
 return <svg viewBox="0 0 24 24" width="20" height="20" fill="none"
  stroke="currentColor" strokeWidth="1.75" strokeLinecap="round"
  strokeLinejoin="round" aria-hidden="true">
  {kind==='quote'?<><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 11h6M9 15h4"/></>:
   kind==='external'?<><rect x="3" y="7" width="12" height="14" rx="2"/><path d="M7 11h4M7 15h4M15 3h6v6M21 3l-8 8"/></>:
   kind==='task'?<><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/></>:
   kind==='activity'?<><path d="M5 3h3l2.1 5.2-2.3 2.1a16 16 0 0 0 6 6l2.1-2.3L21 16v3.1a2 2 0 0 1-2.2 2C10.6 20.4 3.6 13.4 3 5.2A2 2 0 0 1 5 3Z"/></>:
   kind==='deal'?<><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2"/></>:
   kind==='account'?<><path d="M4 21V5l8-3 8 3v16M2 21h20M9 21v-5h6v5M8 8h1M15 8h1M8 12h1M15 12h1"/></>:
   kind==='person'?<><circle cx="12" cy="8" r="4"/><path d="M4 21v-3a8 8 0 0 1 16 0v3"/></>:
   <><rect x="5" y="3" width="15" height="18" rx="2"/><path d="M9 3v18M12 8h5M12 12h5M12 16h3"/></>}
 </svg>;
}

export function QuickCreate({context,launcherLabel}:{context?:RecordCreateContext;launcherLabel?:string}={}) {
  const [open, setOpen] = useState(false);
  const [namedMode, setNamedMode] = useState<NamedCreateMode>(null);
  const [name, setName] = useState('');
  const [more,setMore]=useState(false);
  const [details,setDetails]=useState(emptyRecordCreateDetails);
  const detailsId=useId();
  const resetDetails=()=>{setMore(false);setDetails(emptyRecordCreateDetails);};
  const [allowSameNamePerson,setAllowSameNamePerson]=useState(false);
  const [namedCreateError,setNamedCreateError]=useState('');
  const [pendingCreated,setPendingCreated]=useState<{id:string;kind:'project'|'account'|'person'}|null>(null);
  const namedCreatePending=useRef(false);
  const [namedCreateSaving,setNamedCreateSaving]=useState(false);
  const [recordExternalOpen,setRecordExternalOpen]=useState(false);
  const authMode=useAuthStore(s=>s.mode);
  const organizationId=useAuthStore(s=>s.organizationId);
  const userId=useAuthStore(s=>s.user?.id);
  const teamRole=useAuthStore(s=>s.teamRole);
  const department=useAuthStore(s=>s.teamDepartment);
  const previewRole=useRolePerspectiveStore(s=>s.activePerspective);
  const canRecordExternal=authMode==='local'||(!previewRole&&
    Boolean(organizationId&&userId&&canEditTeamArea(teamRole,department,'crm')));

  const createProject = useCrmStore((state) => state.createProject);
  const createPerson = useCrmStore((state) => state.createContact);
  const people = useCrmStore((state)=>state.contacts);
  const setProjectCompany = useCrmStore((state)=>state.setProjectCompany);
  const updateContact = useCrmStore((state)=>state.updateContact);
  const resolveCompany = useCrmStore((state) => state.resolveCompany);
  const createEntry = useNotebookStore((state) => state.createEntry);
  const openProject = useNavigationStore((state) => state.openProject);
  const openCompany = useNavigationStore((state) => state.openCompany);
  const openPerson = useNavigationStore((state) => state.openPerson);
  const setView = useNavigationStore((state) => state.setView);

  const close = () => {
    // A Deal and its direct Person link are one user-facing operation.
    // Prevent dismissing this dialog before the async link result is known.
    if(namedCreatePending.current&&!pendingCreated)return;
    setOpen(false);
    setNamedMode(null);
    setName('');
    resetDetails();
    setAllowSameNamePerson(false);
    setNamedCreateError('');
    setPendingCreated(null);
  };
  useModalScrollLock(open);
  const sheetRef=useDismissibleLayer<HTMLElement>(open,close);

  const openDocumentPicker = () => {
    close();
    openGuidedQuoteCreation(context);
  };

  const startExternalQuote = () => {
    if(!canRecordExternal)return;
    close();
    setRecordExternalOpen(true);
  };

  const startTask = () => {
    close();
    requestTaskModal({mode:'create',...(context?{associations:[contextTaskAssociation(context)]}:{})});
  };

  const startActivity = () => {
    close();
    // Reuse the one account-scoped CRM Activity editor mounted by App.
    // Don't navigate away or create a second draft-bearing form.
    openActivityComposer(context?{associations:[contextTaskAssociation(context)]}:{});
  };

  const makeNotebookPage = () => {
    createEntry();
    const pageId=useNotebookStore.getState().activeEntryId;
    if(context&&pageId)setNotebookRelatedRecord(pageId,context);
    close();
    setView('notebook');
  };

  const openPendingCreated=()=>{
    if(!pendingCreated)return;
    const saved=pendingCreated;
    close();
    if(saved.kind==='project')openProject(saved.id);
    else if(saved.kind==='person')openPerson(saved.id);
    else openCompany(saved.id);
  };

  // One shared preflight for direct Person–Deal links, whether the Person
  // already exists or is created from this sheet. No orphan Person is created
  // if the team link workspace cannot be loaded.
  const readyDealLinks=async()=>{
    const scope=dealPeopleScope(authMode,organizationId);
    if(!scope)throw new Error('The Deal contacts workspace is unavailable.');
    const current=useDealPeopleStore.getState();
    if(current.scope!==scope||!current.loaded)await current.load(scope);
    const latest=useDealPeopleStore.getState();
    if(latest.scope!==scope||!latest.loaded)
      throw new Error(latest.error||'Deal contacts are unavailable. Retry after they load.');
    return scope;
  };
  const normalizedPersonName=recordNameKey(name);
  const exactPeople=normalizedPersonName?people.filter(person=>
    recordNameKey(person.name||person.email||'')===normalizedPersonName):[];
  const openOrLinkExistingPerson=async(personId:string)=>{
    if(namedCreatePending.current||pendingCreated||!canRecordExternal)return;
    namedCreatePending.current=true;setNamedCreateSaving(true);setNamedCreateError('');
    try{
      const person=useCrmStore.getState().contacts.find(item=>item.id===personId);
      if(!person)throw new Error('That Person is no longer available. Search again.');
      if(context?.kind==='company'){
        if(!useCrmStore.getState().companies.some(item=>item.id===context.id))
          throw new Error('The Company is no longer available.');
        // A Person has one primary Company, so this intentionally reassigns it.
        updateContact(personId,{companyId:context.id});
      }else if(context?.kind==='deal'){
        if(!useCrmStore.getState().projects.some(item=>item.id===context.id))
          throw new Error('The Deal is no longer available.');
        const scope=await readyDealLinks();
        const links=useDealPeopleStore.getState();
        if(links.scope!==scope||!links.loaded)throw new Error('Deal contacts changed workspace. Retry.');
        if(!links.links.some(item=>item.dealId===context.id&&item.personId===personId))
          await links.add(context.id,personId);
      }
      namedCreatePending.current=false;
      close();openPerson(personId);
    }catch(reason){
      setNamedCreateError(reason instanceof Error?reason.message:'Unable to link this Person.');
    }finally{namedCreatePending.current=false;setNamedCreateSaving(false);}
  };

  const submitNamedCreate = async (event: FormEvent) => {
    event.preventDefault();
    // Do not create a second record from Enter + click before the dialog closes.
    if(namedCreatePending.current||pendingCreated)return;
    const clean=name.trim();
    if(!clean||!namedMode)return;
    namedCreatePending.current=true;
    setNamedCreateSaving(true);
    setNamedCreateError('');
    let createdId:string|undefined;
    try{
      if(namedMode==='person'){
        if(!canRecordExternal)throw new Error('You no longer have permission to create People.');
        const existing=useCrmStore.getState().contacts.find(person=>
          recordNameKey(person.name||person.email||'')===recordNameKey(clean));
        if(existing&&!allowSameNamePerson)throw new Error('This Person already exists. Open or link the existing Person below, or confirm that this is someone else.');
        const emailIssue=recordEmailError(details.email);
        if(emailIssue){setMore(true);throw new Error(emailIssue);}
        if(details.email.trim()&&useCrmStore.getState().contacts.some(person=>
          person.email?.toLowerCase()===details.email.trim().toLowerCase())){
          setMore(true);throw new Error('That email already belongs to a Person. Open their existing record instead.');
        }
        let companyId:string|undefined;
        let dealLinkScope:string|null=null;
        if(context?.kind==='company'){
          if(!useCrmStore.getState().companies.some(item=>item.id===context.id))
            throw new Error('The Company is no longer available. Reopen it and retry.');
          companyId=context.id;
        }else if(context?.kind==='deal'){
          const deal=useCrmStore.getState().projects.find(item=>item.id===context.id);
          if(!deal)throw new Error('The Deal is no longer available. Reopen it and retry.');
          dealLinkScope=await readyDealLinks();
          companyId=deal.companyId;
        }
        const personId=createPerson({name:clean,companyId,source:'manual',
          email:details.email.trim()||undefined,phone:details.phone.trim()||undefined,title:details.title.trim()||undefined});
        if(!personId)throw new Error('Could not create Person. Check their name and retry.');
        createdId=personId;
        if(context?.kind==='deal'){
          const links=useDealPeopleStore.getState();
          if(!dealLinkScope||links.scope!==dealLinkScope||!links.loaded)
            throw new Error('Deal contacts changed workspace. Open the new Person and link the Deal.');
          await links.add(context.id,personId);
        }
        namedCreatePending.current=false;
        close();openPerson(personId);
        return;
      }
      if(namedMode==='project'){
        if(!validActionDate(details.dueDate)){setMore(true);throw new Error('Enter a valid bid due date.');}
        // A contextual Deal started from a Person must not appear linked
        // until the shared Deal-Person row is available and acknowledged.
        // Preload the store before creating anything to avoid orphan Deals.
        let personLinkScope:string|null=null;
        if(context?.kind==='person'){
          if(!useCrmStore.getState().contacts.some(item=>item.id===context.id))
            throw new Error('This Person is no longer available. Reopen their record and try again.');
          personLinkScope=dealPeopleScope(authMode,organizationId);
          if(!personLinkScope)throw new Error('The Person link workspace is unavailable.');
          const current=useDealPeopleStore.getState();
          if(current.scope!==personLinkScope||!current.loaded)
            await current.load(personLinkScope);
          const latest=useDealPeopleStore.getState();
          if(latest.scope!==personLinkScope||!latest.loaded)
            throw new Error(latest.error||'Deal contacts are unavailable. Retry after they load.');
        }
        const projectId=createProject(clean,'Discovery',{
          dueDate:details.dueDate,pipeline:normalizeDealPipeline(details.pipeline),nextAction:details.nextAction,
        });
        if(!projectId)throw new Error('Could not create the Deal. Check its name and try again.');
        createdId=projectId;
        if(context?.kind==='company')setProjectCompany(projectId,context.id);
        if(context?.kind==='person'){
          const person=useCrmStore.getState().contacts.find(item=>item.id===context.id);
          if(person?.companyId)setProjectCompany(projectId,person.companyId);
          const links=useDealPeopleStore.getState();
          if(!personLinkScope||links.scope!==personLinkScope||!links.loaded)
            throw new Error('Deal contacts changed workspace. Open the new Deal and link this Person.');
          await links.add(projectId,context.id);
        }
        if(context?.kind==='deal'){
          const parent=useCrmStore.getState().projects.find(item=>item.id===context.id);
          if(parent?.companyId)setProjectCompany(projectId,parent.companyId);
        }
        namedCreatePending.current=false;
        close();
        openProject(projectId);
        return;
      }
      const crm=useCrmStore.getState();
      const alternate=details.alias.trim();
      const hasDetails=Boolean(alternate||details.relationship);
      // Existing Account links still work as before. Details on this create
      // form must never silently overwrite an existing Company.
      if(hasDetails&&companyIdentityMatches(crm.companies,clean).length){
        setMore(true);throw new Error('This Company already exists. Open it to edit its details.');
      }
      if(alternate&&(isInternalCrmAlias(alternate.toLowerCase())||
          !normalizeCompanyIdentity(alternate)||companyIdentityMatches(crm.companies,alternate).length)){
        setMore(true);throw new Error('Enter an alternate name not already attached to a Company.');
      }
      const companyId=resolveCompany(clean,details.relationship==='partner'?'non-customer':'customer');
      if(!companyId)throw new Error('Could not create the Account. Check its name and try again.');
      createdId=companyId;
      if(hasDetails){
        const aliases=alternate?[alternate]:[];
        crm.updateCompany(companyId,details.relationship
          ?companyRelationshipPatch({aliases},details.relationship)
          :{aliases});
      }
      if(context?.kind==='person')updateContact(context.id,{companyId});
      if(context?.kind==='deal')setProjectCompany(context.id,companyId);
      namedCreatePending.current=false;
      close();
      openCompany(companyId);
    }catch(reason){
      const message=reason instanceof Error?reason.message:'Could not create this record.';
      if(createdId){
        // Creation succeeded even if an association failed. Offer a route to
        // the existing record instead of permitting a duplicate retry.
        setPendingCreated({id:createdId,kind:namedMode});
        setNamedCreateError('Record created, but a related link may be incomplete. Open it to review. '+message);
      }else{
        namedCreatePending.current=false;
        setNamedCreateError(message);
      }
    }finally{setNamedCreateSaving(false);}
  };

  const sheet = open ? createPortal(
    <div className="quick-create-backdrop ss-mobile-sheet-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={sheetRef} className="quick-create-sheet ss-mobile-sheet" role="dialog" aria-modal="true" aria-label="Create in SalesShop">
        <MobileSheetHandle onClose={close} disabled={namedCreateSaving}/>
        <header className="quick-create-header">
          <div><span>Quick create</span><strong>{namedMode ? `New ${namedMode === 'project' ? 'deal' : namedMode==='person'?'person':'account'}` : 'What are you working on?'}</strong></div>
          <button type="button" onClick={close} disabled={namedCreateSaving} aria-label="Close quick create">×</button>
        </header>

        {namedMode ? (
          <form className="quick-create-name-form ss-mobile-sheet-body" noValidate onSubmit={event=>{void submitNamedCreate(event);}}>
            <label>
              <span>{namedMode === 'project' ? 'Deal name' : namedMode==='person'?'Person name':'Account / company name'}</span>
              <input autoFocus={typeof window!=='undefined'&&window.matchMedia('(min-width:761px)').matches}
                value={name} maxLength={180} disabled={namedCreateSaving||Boolean(pendingCreated)}
                onChange={(event) => {setName(event.target.value);setAllowSameNamePerson(false);setNamedCreateError('');}}
                placeholder={namedMode === 'project' ? 'e.g. Parkside Apartments' : namedMode==='person'?'e.g. Jordan Smith':'e.g. DeVane Builders'} />
            </label>
            {namedMode==='person'&&context?.kind==='person'&&
              <p className="quick-create-person-helper">A new Person will be unlinked. People can be associated with a Company or Deal afterward.</p>}
            {namedMode==='person'&&context?.kind==='deal'&&
              <p className="quick-create-person-helper">The Person will be linked as a direct Deal contact and use the Deal's Company when available.</p>}
            {namedMode==='person'&&context?.kind==='company'&&
              <p className="quick-create-person-helper">The Person will belong to this Company.</p>}
            {namedMode==='person'&&exactPeople.length>0&&<div className="quick-create-person-matches" role="group"
               aria-label="Matching existing People">
              <small>This Person already exists. Open or link the existing record instead of creating a duplicate.</small>
              {exactPeople.slice(0,5).map(person=><button type="button" key={person.id}
                disabled={namedCreateSaving||Boolean(pendingCreated)}
                onClick={()=>{void openOrLinkExistingPerson(person.id);}}>
                {context?.kind==='company'?'Move to this Company & open':
                 context?.kind==='deal'?'Link to this Deal & open':'Open'} · {person.name||person.email||'Person'}
                {person.email&&person.name&&<span>{person.email}</span>}
              </button>)}
              {context?.kind==='company'&&
               <small>Linking an existing Person here changes their primary Company.</small>}
              <label className="quick-create-person-duplicate-confirm">
               <input type="checkbox" checked={allowSameNamePerson}
                disabled={namedCreateSaving||Boolean(pendingCreated)}
                onChange={event=>setAllowSameNamePerson(event.target.checked)}/>
               This is a different Person with the same name. Create a separate record.
              </label>
             </div>}
            <div className="quick-create-name-actions">
              {!pendingCreated&&<>
                <button type="button" className="quick-create-secondary quick-create-more"
                  aria-expanded={more} aria-controls={more?detailsId:undefined}
                  disabled={namedCreateSaving} onPointerDown={preserveTextFocusOnPointerDown}
                  onClick={()=>setMore(value=>!value)}>
                  More details <span aria-hidden="true">{more?'⌄':'⌃'}</span>
                </button>
                {more&&<RecordCreateDetailsFields id={detailsId}
                  kind={namedMode==='project'?'deal':namedMode==='account'?'company':'person'}
                  value={details} onChange={setDetails} disabled={namedCreateSaving} allowUnclassified/>}
              </>}
              {namedCreateError&&<p className="quick-create-error" role="alert">{namedCreateError}</p>}
              <button type="button" className="quick-create-secondary quick-create-back"
                onClick={() => pendingCreated?close():(setNamedMode(null),setName(''),resetDetails(),setAllowSameNamePerson(false),setNamedCreateError(''))}
                disabled={namedCreateSaving}>
                {pendingCreated?'Close':'Back'}
              </button>
              {pendingCreated?
                <button type="button" className="quick-create-primary" onClick={openPendingCreated}>Open created record</button>:
                <button type="submit" className="quick-create-primary" disabled={!name.trim()||namedCreateSaving||(namedMode==='person'&&exactPeople.length>0&&!allowSameNamePerson)}>
                 {namedCreateSaving?'Creating…':'Create & open'}</button>}
            </div>
          </form>
        ) : (
          <div className={'quick-create-options ss-mobile-sheet-body'+(canRecordExternal?' has-external-quote':'')}>
            <button type="button" className="quick-create-option quick-create-option-primary" onClick={openDocumentPicker}>
              <span className="quick-create-icon"><CreateGlyph kind="quote"/></span>
              <span><strong>New SalesShop Quote</strong><small>Create a Quick Quote or pricing schedule.</small></span>
              <b>›</b>
            </button>
            {canRecordExternal&&<button type="button" className="quick-create-option quick-create-option-primary" onClick={startExternalQuote}>
              <span className="quick-create-icon"><CreateGlyph kind="external"/></span>
              <span><strong>Record External Quote</strong><small>Log a bid sent through a builder platform or outside SalesShop.</small></span>
              <b>›</b>
            </button>}
            <button type="button" className="quick-create-option compact" onClick={startTask}>
              <span className="quick-create-icon"><CreateGlyph kind="task"/></span>
              <span><strong>New Task</strong><small>Open the task editor immediately.</small></span><b>›</b>
            </button>
            <button type="button" className="quick-create-option compact" onClick={startActivity}>
              <span className="quick-create-icon"><CreateGlyph kind="activity"/></span>
              <span><strong>Log Activity</strong><small>Record a call, email, text, video call, or meeting.</small></span><b>›</b>
            </button>
            <div className="quick-create-divider" />
            <button type="button" className="quick-create-option compact" onClick={() => setNamedMode('project')}><span className="quick-create-icon"><CreateGlyph kind="deal"/></span><span><strong>New Deal</strong><small>Add an opportunity or job.</small></span><b>›</b></button>
            <button type="button" className="quick-create-option compact" onClick={() => setNamedMode('account')}><span className="quick-create-icon"><CreateGlyph kind="account"/></span><span><strong>New Account</strong><small>Add a builder, customer, or prospect.</small></span><b>›</b></button>
            {canRecordExternal&&<button type="button" className="quick-create-option compact" onClick={() => setNamedMode('person')}>
              <span className="quick-create-icon"><CreateGlyph kind="person"/></span>
              <span><strong>New Person</strong><small>Create a contact{context?.kind==='company'?' at this Company':context?.kind==='deal'?' on this Deal':''}.</small></span><b>›</b>
            </button>}
            <button type="button" className="quick-create-option compact" onClick={makeNotebookPage}><span className="quick-create-icon"><CreateGlyph kind="notebook"/></span><span><strong>New Notebook Page</strong><small>Capture the thought first.</small></span><b>›</b></button>
          </div>
        )}
      </section>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button type="button" className={context?'connections-record-primary ss-record-new-launcher':'quick-create-launcher'}
        onClick={() => {namedCreatePending.current=false;setNamedCreateError('');setPendingCreated(null);setOpen(true);}} aria-label={context?'New related record':'Quick create'}
        title={context?'Create a record linked to '+context.name:'Quick create'}>
        {launcherLabel??'+'}
      </button>
      {sheet}
      {recordExternalOpen&&<ExternalQuoteBackfillDialog
        initialDealId={context?.kind==='deal'?context.id:undefined}
        onClose={()=>setRecordExternalOpen(false)}
        onRecorded={()=>setRecordExternalOpen(false)}/>} 
    </>
  );
}
