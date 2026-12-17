import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';

const source = path => readFileSync(join(process.cwd(),path),'utf8');
const contains = (text, pieces) => pieces.every(piece=>text.includes(piece));
const app=source('src/App.tsx');
const start=app.indexOf('<nav className="app-tabs"');
const tabs=app.slice(start,app.indexOf('</nav>',start));
const names=['Home','Records','Catalog','Notebook'];
const positions=names.map(name=>tabs.indexOf('>'+name+'</button>'));
assert(positions.every(position=>position>=0),'Missing desktop navigation item');
assert.deepEqual(positions,[...positions].sort((a,b)=>a-b),'Incorrect desktop navigation order');

assert(app.includes('PRIMARY_NAV_DESTINATIONS'),'Nav shortcuts must remain defined');
assert(app.includes('event.code'),'Keyboard shortcuts must use physical digit keys');
assert(app.includes("closest('input,textarea,select,[contenteditable]"),'Shortcuts must ignore editing controls');
const quick=source('src/components/BoardQuickCreate.tsx');
assert(contains(quick,[
  'className="board-create-name-input"','<RecordCreateMoreButton',
  '<UnifiedRecordPicker kind="Company"','<UnifiedRecordPicker kind="Person"',
  'personIds,newPeopleNames','Bid due date',
  "kind==='Deal'&&hasOptionalDetails?details:undefined",
  'onCreate={value=>{setCompanyId',
  // Name-first creation now validates existing People and stages a unique
  // new name; it no longer uses the old one-line onCreate setter.
  'onCreate={value=>{',
  'recordNameKey(p.name)===recordNameKey(clean)',
  'recordNameKey(n)===recordNameKey(clean)',
  'setNewPeopleNames(names=>[...names,clean])',
  // #345 returns a typed partial-create result when the Deal exists but a
  // Company/Person link failed. Do not restore the old ID-only contract.
  'const result=await onCreate(',
  "if(typeof result==='object')",
  'setPendingCreated(result.id)',
  'setError(result.warning)',
  'if(!clean||savingRef.current||pendingCreated)return',
  'onClick={openPendingCreated}',
  'Open created {kind.toLowerCase()}'
]),'Board Deal quick-create details or partial-save recovery changed');

const board=source('src/components/Board.tsx');
assert(contains(board,[
  'const createDealWithDetails=async',
  // Stage and value are now selected before creation; Discovery is the default.
  "const id=createProject(name,details?.stage??'Discovery'",
  'amount:details?.amount',
  "details?.pipeline==='unassigned'?undefined",
  'if(details?.dueDate)updateProject(id,{dueDate:details.dueDate})',
  'await useDealPeopleStore.getState().add(id,personId)',
  'if(companyId)setProjectCompany(id,companyId)'
]),'Board Deal relationship persistence changed');
const preflight=board.indexOf('for(const id of details?.personIds??[])');
const created=board.indexOf("const id=createProject(name,details?.stage??'Discovery'");
const linkPeople=board.indexOf('for(const personId of personIds)');
assert(preflight>=0&&created>preflight&&linkPeople>created,
  'Board must validate People before creating the Deal and link them only after creation');
assert(board.includes('satisfies BoardPartialCreate'),
  'Partial Deal relationship failures must preserve the created Deal ID');

// Records retains the Board and Table directory's shared search/filter results,
// record-preview workflow, and consolidated Tasks and Activities navigation.
const connections=source('src/components/Connections.tsx');
const recordsNav=source('src/components/RecordsSectionNav.tsx');
const beta=source('src/components/QuotesMobileBeta.tsx');
assert(contains(connections,[
  '<WorkspaceHeader title="Records"',
  '<RecordsSectionNav selected={tab as RecordsSection}',
  "if(next==='quotes'){requestRecordsQuotesLibrary();setView('quotes');return;}",
  '<TasksWorkspace embedded externalQuery={query}/>',
]),'Records navigation must open the real Quotes workspace, preserving Tasks');
assert(contains(recordsNav,[
  "id:'companies',label:'Companies'",
  "id:'people',label:'People'",
  "id:'deals',label:'Deals'",
  "id:'quotes',label:'Quotes'",
  "id:'tasks',label:'Tasks'",
  "id:'suppliers',label:'Suppliers'",
  "id:'pages',label:'Pages'",
  "id:'activity',label:'Activity'",
]),'Records section tabs or More directories changed');
assert(contains(beta,[
  '<RecordsSectionNav selected="quotes"',
  'mobileTabs={RECORDS_SECTIONS.map',
  'Filter quote document type',
  'QuoteMatrixBuilder',
]),'Full Quotes library must remain accessible under Records');
const companiesBoard=source('src/components/AccountsBoard.tsx');
const recordShell=source('src/components/RecordPageLayout.tsx');
assert(contains(connections,[
  'const [tabSearches,setTabSearches]',
  "sessionStorage.setItem(SEARCH_KEY",
  'const allowedCompanyIds=useMemo(',
  'const allowedDealIds=useMemo(',
  'allowedCompanyIds={allowedCompanyIds}',
  'allowedDealIds={allowedDealIds}',
  'pipelineFilter={pipelineFilter}',
  'toolbarFilters={dealPipelineControl}',
  'toolbarFilters={companyFilterControl}',
  'companyToolbarControl={companyFilterControl}',
  'onGoToQuotePage={openQuoteMetadata}',
  'const previousRelated=',
  'if(focusedDealId&&relatedBack(focusedDealId))return',
  'onScrollCapture={rememberScroll}',
]),'Records search, relationship navigation or scroll restoration regressed');
assert(contains(board,[
  'allowedDealIds?allowedDealIds.has(project.id)',
  'const pipelineView=pipelineFilter??localPipelineView',
  'onPipelineFilterChange?.(next)',
  'onClick={onOpen}',
  'onGoToQuotePage={onOpenQuoteMetadata}',
]),'Embedded Deal Board and Table record parity regressed');
assert(contains(companiesBoard,[
  'allowedCompanyIds.has(company.id)',
  'onClick={()=>setPreview({kind:\'company\',id:company.id})}',
  'onGoToQuotePage={onOpenQuoteMetadata}',
]),'Embedded Company Board and Table record parity regressed');
assert(contains(recordShell,[
  "backLabel='Records'",
  '← {backLabel}',
]),'Record breadcrumb context regressed');

const inline=source('src/components/RecordInlineProperty.tsx');
assert(contains(inline,[
  'ss-record-inline-property','ss-record-pencil',
  "aria-label={'Edit '+label}",'!editing?',
  "aria-label={'Save '+label}"
]),'Inline property editor changed');

// #372 consolidates the three-column Records layout: persistent details and
// resources at left, main CRM Connections at center, and Recents at right.
const recents=source('src/components/RecordRecentsPanel.tsx');
assert(contains(recents,[
  'role="tablist"','role="tab"',
  "useState<'quotes'|'history'>('quotes')",
  "tab==='quotes'?quotes:historyContent"
]),'Recents tabs changed');
const tabbed=source('src/components/RecordTabbedGroup372.tsx');
assert(contains(tabbed,[
 'role="tablist"','role="tabpanel"','aria-selected={selected.id===item.id}'
]),'Shared Records grouped panel navigation changed');
for(const page of ['CompanyRecordPage','DealRecordPage','PersonRecordPage']){
  const content=source('src/components/'+page+'.tsx');
  const center=content.slice(content.indexOf('center={<>'),content.indexOf('right={<>'));
  const right=content.slice(content.indexOf('right={<>'));
  assert(center.includes('<RecordTabbedGroup372 title="Connections"'),
    page+' missing center Connections tabs');
  assert(center.includes('<RecordTasksPanel'),page+' missing center Tasks action');
  assert(right.includes('<RecordRecentsPanel'),page+' missing right-column Recents');
  assert(right.includes('historyCount={'),page+' missing relationship history in Recents');
  assert(!right.includes('<RecordTasksPanel'),page+' Tasks duplicated in right column');
  assert(contains(content,['<RecordActionsMenu','<RecordInlineProperty',"{id:'about',label:'About',toolbar:{label:'Details'},content:<>",'RecordUnlinkAction']),
    page+' missing local edit and guarded connection unlink assets');
}
for(const page of ['DealRecordPage','PersonRecordPage'])
  assert(source('src/components/'+page+'.tsx').split('center={<>')[1].includes('<RecordCard title="Company"'),
    page+' missing center Company relationship');

// #332e moved visual Unlink controls into a single confirmation/busy/error
// component. Keep the gate focused on the actual safety boundary and callers,
// not the previous inline button markup.
const sharedUnlink=source('src/components/RecordUnlinkButton.tsx');
assert(contains(sharedUnlink,[
  'className="ss-record-unlink-button"',
  'window.confirm(confirmation)',
  'disabled={disabled||busy}',
  'try{await onUnlink();}',
  'role="alert"'
]),'Shared record Unlink confirmation or busy/error behavior changed');
const tasks=source('src/components/RecordTasksPanel.tsx');
assert(contains(tasks,[
  'editing&&!preview&&storedScope===scope&&!isProtectedBidTask(task)',
  'normalizedTaskAssociations(task).filter(',
  '<RecordUnlinkButton',
  "confirmation={'Unlink this Task from '+name"
]),'Task unlink protections changed');
const people=source('src/components/DealPersonRelationships.tsx');
// The per-person Role button is intentionally gone; optional roles remain on
// newly linked contacts. Add Person lives in the People tab's action toolbar.
assert(people.includes('<RecordTabToolbar label="People"'),
  'Deal People toolbar missing');
assert(people.includes('triggerLabel="+ Add Person"'),
  'Add Person must remain in the tab toolbar');
assert(!people.includes('>Role</button>'),
  'Removed per-person Role button was restored');
assert(people.includes('link.role||person.title'),
  'Existing Deal contact roles must remain readable');
assert.equal((people.match(/<RecordUnlinkButton /g)||[]).length,2,
  'People unlink control mismatch');
assert(contains(people,[
  'editing&&manager.editable&&<div className="ss-deal-relations-row-actions">',
  '<RecordUnlinkButton disabled={busy}',
  'editing&&manager.editable&&<RecordUnlinkButton disabled={busy}',
  'manager.remove(dealId,person.id)',
  'manager.remove(deal.id,personId)'
]),'Direct Deal–Person unlink permission or persistence protection changed');
const menu=source('src/components/RecordActionsMenu.tsx');
const safeUnlink=source('src/components/RecordUnlinkAction.tsx');
assert(contains(menu,['Delete record…','window.confirm('])&&
  !menu.includes('Unlink connections')&&
  contains(safeUnlink,['<RecordUnlinkButton',"['Draft','Ready'].includes(quote.status)",
    "Issued and archived Quotes are immutable."]),
  'Local unlink safety and record deletion protections changed');

process.stdout.write('Board and record-page source regression gate passed.\\n');
