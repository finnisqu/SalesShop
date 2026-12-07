import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { RecordPageLayout, RecordCard, RecordProperty } from './RecordPageLayout';
import {RecordInlineProperty} from './RecordInlineProperty';
import {RecordContactIcon374} from './RecordContactIcon374';
import {RecordActionsMenu} from './RecordActionsMenu';
import {RecordRecentsPanel} from './RecordRecentsPanel';
import {RecordTabbedGroup372} from './RecordTabbedGroup372';
import {CompanyForecastEditor375} from './CompanyForecastEditor375';
import {RecordNotebookPanel374} from './RecordNotebookPanel374';
import {canEditTeamArea} from '../services/teamDepartments';
import {QuickCreate} from './QuickCreate';
import {openActivityComposer} from '../services/taskActivityWorkflow';
import {RecordRelationshipPicker} from './RecordRelatedActions';
import {RecordUnlinkAction} from './RecordUnlinkAction';
import {RecordTasksPanel} from './RecordTasksPanel';
import {RecordFilesPanel} from './RecordFilesPanel';
import {ourOrgPeople,rosterGroupForContact} from '../services/ourOrganizationDirectory';
import {RecordEditField,RecordFormFeedback,nonnegativeFieldError,recordEmailError,RECORD_CHANGE_APPLIED_MESSAGE,type RecordFormNotice} from './RecordFormFeedback';
import { companyRecordView } from '../services/companyRecordView';
import {companyTelephoneHref} from '../services/companyContactDetails';
import {type CompanyPatch} from '../types/crm';
import {companyRelationship,companyRelationshipLabel,companyRelationshipPatch,
 isOurCompany,visibleCompanyAliases,type EditableCompanyRelationship}
 from '../services/companyRelationship';
import { displayQuoteNumber, quoteTotal } from '../types/quote';
import { useCrmStore } from '../store/crmStore';
import {usePersonalTaskStore,taskScope} from '../store/personalTaskStore';
import {useAuthStore} from '../store/authStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {companyRelationshipHistory} from '../services/companyRelationshipHistory';
import {CrmOwnerControl} from './CrmOwnerControl';
import {CompanyRelationshipTimeline} from './CompanyRelationshipTimeline';
import {CalendarActivityPreview} from './CalendarActivityPreview';
import {externalQuoteActivities} from '../services/salesQuoteRegistry';
import {requestTaskModal} from '../services/taskModalEvents';
import { useQuoteStore } from '../store/quoteStore';
import {openGuidedQuoteCreation} from '../services/quoteCreationNavigation';
import { useNavigationStore } from '../store/navigationStore';

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};
const optionalNumber = (value: string) => value.trim() === '' ? undefined : Number(value);

export function CompanyRecordPage({ companyId, onBack, backLabel }: { companyId: string; onBack: () => void; backLabel?: string }) {
  const companies = useCrmStore((state) => state.companies);
  const crmHydrated = useCrmStore((state) => state.hydrated);
  const contacts = useCrmStore((state) => state.contacts);
  const projects = useCrmStore((state) => state.projects);
  const activities = useCrmStore((state) => state.activities);
  const updateCompany = useCrmStore((state) => state.updateCompany);
  const quotes = useQuoteStore((state) => state.quotes);
  const hydrateQuotes = useQuoteStore((state) => state.hydrate);
  const openQuote = useNavigationStore((state) => state.openQuote);
  const openProject = useNavigationStore((state) => state.openProject);
  const openPerson = useNavigationStore((state) => state.openPerson);
  const openCompany = useNavigationStore((state) => state.openCompany);
  const openNotebookPage=useNavigationStore(state=>state.openNotebookPage);
  const [activityPreviewId,setActivityPreviewId]=useState<string|null>(null);
  const [editing, setEditing] = useState(false);
  const [unlinking,setUnlinking]=useState(false);
  const [unlinkingQuotes,setUnlinkingQuotes]=useState(false);
  const [newAlias, setNewAlias] = useState('');
  const [editError,setEditError]=useState('');
  const [notice,setNotice]=useState<RecordFormNotice|null>(null);
  const company = companies.find((candidate) => candidate.id === companyId);
  const [draft, setDraft] = useState({
    name: company?.name ?? '', email: company?.email ?? '', phone: company?.phone ?? '', relationship: company?companyRelationship(company):'unclassified' as const,
    annualUnits: company?.annualUnits?.toString() ?? '',
    averageUnitValue: company?.averageUnitValue?.toString() ?? '',
    expectedSharePct: company?.expectedSharePct?.toString() ?? '',
  });

  useEffect(() => { hydrateQuotes(); }, [hydrateQuotes]);
  useEffect(() => {
    setEditing(false);setUnlinking(false);setUnlinkingQuotes(false);
    setActivityPreviewId(null);
    setNewAlias('');
    setEditError('');setNotice(null);
  }, [companyId]);
  useEffect(() => {
    if (!editing && company) setDraft({
      name: company.name, email: company.email ?? '', phone: company.phone ?? '', relationship: companyRelationship(company),
      annualUnits: company.annualUnits?.toString() ?? '',
      averageUnitValue: company.averageUnitValue?.toString() ?? '',
      expectedSharePct: company.expectedSharePct?.toString() ?? '',
    });
  }, [company, editing]);

  const related = useMemo(
    () => company ? companyRecordView(company, contacts, projects, activities, quotes) : null,
    [company, contacts, projects, activities, quotes],
  );
  const privateTasks=usePersonalTaskStore(state=>state.tasks);
  const storedTaskScope=usePersonalTaskStore(state=>state.scope);
  const authMode=useAuthStore(state=>state.mode);
  const teamRole=useAuthStore(state=>state.teamRole);
  const department=useAuthStore(state=>state.teamDepartment);
  const userId=useAuthStore(state=>state.user?.id);
  const organizationId=useAuthStore(state=>state.organizationId);
  const perspective=useRolePerspectiveStore(state=>state.activePerspective);
  const canEditRecord=!perspective&&(authMode==='local'||Boolean(organizationId&&userId&&
    canEditTeamArea(teamRole,department,'crm')));
  useEffect(()=>{if(!canEditRecord){setEditing(false);setUnlinking(false);setUnlinkingQuotes(false);}},[canEditRecord]);
  const personalScope=taskScope(authMode,organizationId,userId);
  const timelineQuotes=useMemo(()=>authMode==='cloud'
    ?quotes.filter(q=>q.ownerUserId===userId):quotes,[authMode,quotes,userId]);
  const timeline=useMemo(()=>company?companyRelationshipHistory({
    company,contacts,projects,activities,quotes:timelineQuotes,
    tasks:personalScope&&storedTaskScope===personalScope&&!perspective?privateTasks:[],
    personalTaskScope:personalScope&&storedTaskScope===personalScope&&!perspective
      ?personalScope:null,
  }):[],[company,contacts,projects,activities,timelineQuotes,privateTasks,
      personalScope,storedTaskScope,perspective]);
  const companyDealIds=new Set(projects.filter(p=>p.companyId===companyId).map(p=>p.id));
  const externalQuotes=externalQuoteActivities(activities).filter(a=>
    (a.companyId===companyId||!!a.projectId&&companyDealIds.has(a.projectId)))
    .sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
  // Our Organization is a roster, not a second copy of World Stone contacts.
  // Include its members on the SELF company record without replacing anyone's
  // real Company (especially subcontractors' own firms).
  const listedPeople=useMemo(()=>{
    if(!related)return[];
    if(!company||!isOurCompany(company))return related.relatedContacts;
    const members=ourOrgPeople(contacts,companies);
    const seen=new Set(related.relatedContacts.map(person=>person.id));
    return [...related.relatedContacts,...members.filter(person=>!seen.has(person.id))];
  },[related,company,companies,contacts]);
  if (!crmHydrated) return <section className="connections-record-missing" role="status">Loading company record…</section>;
  if (!company || !related) return <section className="connections-record-missing" role="status">
    <h1>Company not available</h1>
    <p>This record may have been removed or you may not have access to it.</p>
    <button type="button" onClick={onBack}>Back to Companies</button>
  </section>;

  const saveCompany = (event: FormEvent) => {
    event.preventDefault();
    if(!canEditRecord){setEditError('You no longer have permission to edit this Company.');return;}
    const message=!draft.name.trim()?'Enter a company name.':
      recordEmailError(draft.email)||
      nonnegativeFieldError(draft.annualUnits,'Annual units')||
      (draft.annualUnits.trim()&&!Number.isInteger(Number(draft.annualUnits))?'Annual units must be a whole number.':'')||
      nonnegativeFieldError(draft.averageUnitValue,'Average revenue / unit')||
      nonnegativeFieldError(draft.expectedSharePct,'Expected share',100);
    if(message){setEditError(message);return;}
    setEditError('');
    try{
      // SELF designation is now managed only under Settings > Company.
      const relationshipPatch:CompanyPatch=isOurCompany(company)||draft.relationship==='unclassified'?{}
        :companyRelationshipPatch(company,draft.relationship as EditableCompanyRelationship);
      updateCompany(company.id, {
        name: draft.name.trim(),
        email: draft.email.trim(),
        phone: draft.phone.trim(),
        ...relationshipPatch,
        annualUnits: optionalNumber(draft.annualUnits),
        averageUnitValue: optionalNumber(draft.averageUnitValue),
        expectedSharePct: optionalNumber(draft.expectedSharePct),
      });
      setEditing(false);
      setNotice({kind:'applied',message:RECORD_CHANGE_APPLIED_MESSAGE});
    }catch(reason){setEditError(reason instanceof Error?reason.message:'Unable to apply company changes.');}
  };
  const newQuote = () => {
    // Follow the named template workflow and retain the originating Company.
    openGuidedQuoteCreation({kind:'company',id:company.id,name:company.name});
  };
  const addAlias = (event: FormEvent) => {
    event.preventDefault();
    const alias = newAlias.trim();
    if (!alias || company.aliases?.some((existing) => existing.toLowerCase() === alias.toLowerCase())) return;
    updateCompany(company.id, { aliases: [...(company.aliases ?? []), alias] });
    setNewAlias('');
  };

  const phoneHref=companyTelephoneHref(company.phone);
  return <><RecordPageLayout entityType="company" recordKey={company.id} title={company.name} onBack={onBack} backLabel={backLabel}
    badge={<><span className={'connections-record-stage'+(isOurCompany(company)?' is-self-company':'')}>
      {isOurCompany(company)?'SELF · Our Company':companyRelationshipLabel(company)}
      </span><span>{related.relatedProjects.length} deals</span>
      <span>{related.relatedQuotes.length+externalQuotes.length} linked quotes</span></>}
    headerShortcuts={(company.email||phoneHref)?<>
      {company.email&&<a href={'mailto:'+encodeURIComponent(company.email.trim()).replace(/%40/g,'@')} aria-label={'Email '+company.name} title="Email Company"><RecordContactIcon374 kind="email"/></a>}
      {phoneHref&&<a href={phoneHref} aria-label={'Call '+company.name} title="Call Company"><RecordContactIcon374 kind="call"/></a>}
    </>:undefined}
    actions={<>
      {canEditRecord&&!isOurCompany(company)&&<RecordActionsMenu
         onDelete={async()=>{await useCrmStore.getState().deleteCompany(company.id);onBack();}}/>}
      <button type="button" className="sales-log-launcher" onClick={()=>openActivityComposer({associations:[{
        type:'company',id:company.id,label:'Company · '+company.name,
      }]})}>Log Activity</button>
      <QuickCreate context={{kind:'company',id:company.id,name:company.name}} launcherLabel="+ New"/>
    </>}
    left={<>
      <RecordTabbedGroup372 title={company.name} personalTarget="company" initialTab="about" items={[
 {id:'about',label:'About',toolbar:{label:'Details'},content:<>
  <RecordCard title="About this company">
        <RecordFormFeedback notice={notice}/>
        {editing ? <form className="connections-record-edit-form" noValidate onChange={()=>setEditError('')} onSubmit={saveCompany}>
          <RecordEditField label="Company name" required error={editError==='Enter a company name.'?editError:undefined}>
            {control=><input {...control} autoFocus value={draft.name} onChange={event=>setDraft({...draft,name:event.target.value})}/>}
          </RecordEditField>
          <RecordEditField label="General email" error={editError==='Enter a valid email address.'?editError:undefined}>
            {control=><input {...control} type="email" value={draft.email} onChange={event=>setDraft({...draft,email:event.target.value})}/>}
          </RecordEditField>
          <label>Main phone<input type="tel" value={draft.phone} onChange={event=>setDraft({...draft,phone:event.target.value})}/></label>
          {!isOurCompany(company)&&<label>Relationship<select value={draft.relationship}
            onChange={event=>setDraft({...draft,relationship:event.target.value as EditableCompanyRelationship})}>
            <option value="unclassified" disabled>Not classified</option>
            <option value="prospect">Prospect</option>
            <option value="customer">Customer</option>
            <option value="partner">Partner / other</option>
          </select></label>}
          <label>Annual units<input type="number" min="0" step="1" value={draft.annualUnits} onChange={(event) => setDraft({ ...draft, annualUnits: event.target.value })} /></label>
          <label>Average revenue / unit<input type="number" min="0" step="0.01" value={draft.averageUnitValue} onChange={(event) => setDraft({ ...draft, averageUnitValue: event.target.value })} /></label>
          <label>Expected share (%)<input type="number" min="0" max="100" step="0.1" value={draft.expectedSharePct} onChange={(event) => setDraft({ ...draft, expectedSharePct: event.target.value })} /></label>
          <RecordFormFeedback notice={editError&&!['Enter a company name.','Enter a valid email address.'].includes(editError)?{kind:'error',message:editError}:null}/>
          <div className="connections-record-form-actions ss-record-editor-actions">
            <button type="button" onClick={() => setEditing(false)}>Cancel</button>
            <button type="submit" className="connections-record-primary">Save changes</button>
          </div>
        </form> : <div className="connections-record-properties-list">
          <RecordInlineProperty label="Company name" value={company.name}
            disabled={!canEditRecord} onSave={value=>{
              if(!value.trim())throw new Error('Enter a company name.');
              updateCompany(company.id,{name:value.trim()});
            }}/>
          <RecordInlineProperty label="General email" type="email" value={company.email??''}
            disabled={!canEditRecord} validate={recordEmailError}
            onSave={value=>updateCompany(company.id,{email:value.trim()})}/>
          <RecordInlineProperty label="Main phone" type="tel" value={company.phone??''}
            disabled={!canEditRecord}
            onSave={value=>updateCompany(company.id,{phone:value.trim()})}/>
          <RecordInlineProperty label="Relationship" value={companyRelationship(company)}
            display={companyRelationshipLabel(company)}
            disabled={!canEditRecord||isOurCompany(company)}
            type="select" options={[
              {value:'unclassified',label:'Unclassified'},
              {value:'prospect',label:'Prospect'},
              {value:'customer',label:'Customer'},
              {value:'partner',label:'Partner / other'},
            ]}
            onSave={value=>{
              if(value==='unclassified')return;
              updateCompany(company.id,companyRelationshipPatch(company,value as EditableCompanyRelationship));
            }}/>
          <CrmOwnerControl kind="company" recordId={company.id} ownerUserId={company.ownerUserId} showChange={false}/>
          {isOurCompany(company)&&<span className="connections-company-self-inline">SELF · Linked to Our Organization</span>}
          <RecordProperty label="Created">{dateLabel(company.createdAt)}</RecordProperty>
          <RecordProperty label="Last updated">{dateLabel(company.updatedAt)}</RecordProperty>
        </div>}
        {editing&&<CrmOwnerControl kind="company" recordId={company.id} ownerUserId={company.ownerUserId}/>}
      </RecordCard>
 <h3 className="ss-record-subsection-title">Aliases</h3>
 <RecordCard title="Known aliases">
        <div className="connections-record-aliases">
          {visibleCompanyAliases(company).map((alias) => <span key={alias}>{alias}
            <button type="button" aria-label={'Remove alias ' + alias} onClick={() => updateCompany(company.id, { aliases: (company.aliases ?? []).filter((item) => item !== alias) })}>×</button>
          </span>)}
          {!visibleCompanyAliases(company).length && <p className="connections-record-helper">No alternate names saved.</p>}
        </div>
        <form className="connections-record-alias-form" onSubmit={addAlias}>
          <input value={newAlias} onChange={(event) => setNewAlias(event.target.value)} aria-label="New company alias" placeholder="Add an alternate name" />
          <button type="submit" disabled={!newAlias.trim()}>Add</button>
        </form>
      </RecordCard>
 </>},
 ...(company.kind==='customer'?[{id:'forecast',label:'Forecast',content:<>
<CompanyForecastEditor375 company={company} canEdit={canEditRecord}/>
 </>}]:[]),
 {id:'files',label:'Files',internalToolbar:true,content:<>
<RecordFilesPanel target={{kind:'company',id:company.id,title:company.name}}/>
 </>},
 {id:'notebook',label:'Notebook',internalToolbar:true,content:<>
<RecordNotebookPanel374 kind="company" id={company.id} title={company.name} onOpenPage={openNotebookPage}/>
 </>},
]}/>
    </>}
    center={<>
      <RecordTabbedGroup372 title="Connections" showTitle items={[
 {id:'deals',label:'Deals',count:related.relatedProjects.length,tools:canEditRecord?<button type="button" aria-label={unlinking?'Done managing links':'Manage links'}
    onClick={()=>setUnlinking(v=>!v)}>{unlinking?'Done':'Manage'}</button>:undefined,
  toolbar:{label:'Linked deals',meta:related.relatedProjects.length+' linked',
    actions:<RecordRelationshipPicker source={{kind:'company',id:company.id,name:company.name}} target="deal"/>},
  content:<>
<RecordCard title="Deals" extra={<span>{related.relatedProjects.length}</span>}>
        <div className="connections-record-entity-list">
          {related.relatedProjects.map((project) => <div className="ss-record-associated-row" key={project.id}>
            <button type="button" onClick={() => openProject(project.id)}>
              <strong>{project.name}</strong><small>{project.stage}{project.dueDate ? ' · Due ' + dateLabel(project.dueDate) : ''}</small>
            </button>
            {unlinking&&<RecordUnlinkAction source={{kind:'company',id:company.id,name:company.name}}
              target={{kind:'deal',id:project.id,name:project.name}}/>}
          </div>)}
          {!related.relatedProjects.length && <p className="connections-record-empty">No deals linked yet.</p>}
        </div>
      </RecordCard>
 </>},
 {id:'tasks',label:'Tasks',tools:canEditRecord?<button type="button" aria-label={unlinking?'Done managing links':'Manage links'}
    onClick={()=>setUnlinking(v=>!v)}>{unlinking?'Done':'Manage'}</button>:undefined,
  internalToolbar:true,content:<>
<RecordTasksPanel kind="company" id={company.id} name={company.name} editing={unlinking}/>
 </>},
 {id:'people',label:'People',count:listedPeople.length,tools:canEditRecord?<button type="button" aria-label={unlinking?'Done managing links':'Manage links'}
    onClick={()=>setUnlinking(v=>!v)}>{unlinking?'Done':'Manage'}</button>:undefined,
  toolbar:{label:'Linked people',meta:listedPeople.length+' linked',
    actions:<RecordRelationshipPicker source={{kind:'company',id:company.id,name:company.name}} target="person"/>},
  content:<>
<RecordCard title={isOurCompany(company)?'People · Our Organization':'People'} extra={<span>{listedPeople.length}</span>}>
        <div className="connections-record-entity-list">
          {listedPeople.map(person=><article key={person.id} className="ss-company-person-card">
            <div className="ss-company-person-card-heading">
              <div className="ss-company-person-card-identity">
                <strong>{person.name||person.email||'Unnamed contact'}</strong>
                <small>{[isOurCompany(company)&&rosterGroupForContact(person,companies)
                   ?rosterGroupForContact(person,companies)==='employees'?'Employee':'Subcontractor'
                   :'',
                  person.title].filter(Boolean).join(' · ')||'Person'}</small>
              </div>
              <div className="ss-company-person-card-navigation">
                {unlinking?<RecordUnlinkAction source={{kind:'company',id:company.id,name:company.name}}
                  target={{kind:'person',id:person.id,name:person.name||person.email||'Unnamed person'}}/>:
                <button type="button" onClick={()=>openPerson(person.id)}
                  aria-label={'Open Person record for '+(person.name||person.email||'Unnamed person')}>
                  Open person →
                </button>}
              </div>
            </div>
            {(person.email||person.phone)&&<div className="ss-company-person-card-contact-actions"
              aria-label={'Contact '+(person.name||person.email||'this person')}>
              {person.email&&<a href={'mailto:'+person.email.trim()}
                aria-label={'Email '+(person.name||person.email)} title="Email Person">
                <RecordContactIcon374 kind="email"/></a>}
              {person.phone&&<a href={'tel:'+person.phone.replace(/[^0-9+*#]/g,'')}
                aria-label={'Call '+(person.name||person.phone)} title="Call Person">
                <RecordContactIcon374 kind="call"/></a>}
              {person.phone&&<a href={'sms:'+person.phone.replace(/[^0-9+*#]/g,'')}
                aria-label={'Text '+(person.name||person.phone)} title="Text Person">
                <RecordContactIcon374 kind="text"/></a>}
            </div>}
          </article>)}
          {!listedPeople.length && <p className="connections-record-empty">No people linked yet.</p>}
        </div>
      </RecordCard>
 </>},
]}/>
    </>}
    right={<>
<RecordRecentsPanel quoteCount={related.relatedQuotes.length+externalQuotes.length}
        activityCount={related.relatedActivities.length}
        quoteActions={<>
        {canEditRecord&&related.relatedQuotes.length>0&&<div className="ss-record-local-actions">
         <button type="button" onClick={()=>setUnlinkingQuotes(v=>!v)}>
          {unlinkingQuotes?'Done managing Quote links':'Manage Quote links'}</button>
        </div>}
        </>}
        quotes={<>        <div className="connections-record-entity-list">
          {related.relatedQuotes.map((quote) => <div className="ss-record-associated-row" key={quote.id}>
            <button type="button" onClick={() => openQuote(quote.id)}>
              <strong>{quote.title || displayQuoteNumber(quote)}</strong>
              <small>SalesShop · {displayQuoteNumber(quote)} · {quote.status} · {money.format(quoteTotal(quote))}</small>
            </button>
            {unlinkingQuotes&&<RecordUnlinkAction source={{kind:'company',id:company.id,name:company.name}}
              target={{kind:'quote',id:quote.id,name:quote.title||displayQuoteNumber(quote)}}/>}
          </div>)}
          {externalQuotes.map(activity=><button type="button" key={activity.id}
            onClick={()=>setActivityPreviewId(activity.id)}
            aria-label={'View external quote details '+activity.summary}>
            <strong>External quote · {activity.metadata?.amount===undefined?'Value not recorded':money.format(activity.metadata.amount)}</strong>
            <small>{activity.metadata?.externalQuoteFormat||'Builder platform'} · Sent {activity.metadata?.bidSentDate||activity.occurredAt.slice(0,10)}</small>
          </button>)}
          {!related.relatedQuotes.length&&!externalQuotes.length&&
            <p className="connections-record-empty">No quotes linked yet. Create a SalesShop quote or record an external bid through a Deal.</p>}
        </div>
        <RecordRelationshipPicker source={{kind:'company',id:company.id,name:company.name}} target="quote"/>
      </>} activities={<div className="ss-record-recent-activity-list">
        {related.relatedActivities.slice(0,12).map(activity=>
          <button type="button" key={activity.id} onClick={()=>setActivityPreviewId(activity.id)}>
            <strong>{activity.summary}</strong>
            <small>{dateLabel(activity.occurredAt)}</small>
          </button>)}
        {!related.relatedActivities.length&&<p className="connections-record-empty">No Activities recorded yet.</p>}
      </div>} history={<>
<RecordCard title="Relationship history" extra={<span>{timeline.length} events</span>}>
        <div className="ss-record-history-timeline" aria-label="Company relationship history"><CompanyRelationshipTimeline items={timeline} onOpenTarget={target=>{
          if(target.kind==='activity'){setActivityPreviewId(target.id);return;}
          if(target.kind==='person')openPerson(target.id);
          if(target.kind==='deal')openProject(target.id);
          if(target.kind==='quote')openQuote(target.id);
          if(target.kind==='task')requestTaskModal({mode:'preview',id:target.id});
        }}/></div>
      </RecordCard>
 </>} historyCount={timeline.length}/>
    </>}
  />
  {activityPreviewId&&<CalendarActivityPreview activityId={activityPreviewId}
    onClose={()=>setActivityPreviewId(null)}
    onSelect={(kind,id)=>{
      setActivityPreviewId(null);
      if(kind==='person')openPerson(id);
      else if(kind==='deal')openProject(id);
      else if(kind==='quote')openQuote(id);
      else if(kind==='company')openCompany(id);
    }}/>}
  </>;
}
