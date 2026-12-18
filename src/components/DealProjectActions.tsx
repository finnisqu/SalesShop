import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { MilestoneFormActions } from './MilestoneFormActions';
import { RecordCreateMoreButton } from './RecordCreateMoreButton';
import { RecordCard } from './RecordPageLayout';
import { useAuthStore } from '../store/authStore';
import { projectActionTaskId, taskScope, usePersonalTaskStore } from '../store/personalTaskStore';
import { requestTaskModal } from '../services/taskModalEvents';
import {
  actionDeadline, actionGroupName, addProjectActionTemplate, emptyProjectAction, makeProjectAction,
  nextProjectAction, projectActionGroupKey, PROJECT_ACTION_GROUP_LIMIT, PROJECT_ACTION_LIMIT,
  PROJECT_ACTION_NOTES_LIMIT, PROJECT_ACTION_TITLE_LIMIT, todayForProjectActions,
  type ActionDraft, type ProjectAction,
} from '../services/projectActions';
import {
  loadProjectActions, saveProjectActions, type ProjectActionScope, type ProjectActionSnapshot,
} from '../services/projectActionRepository';
import {gmailMilestoneSources} from '../services/emailProjectAction';
import {emailWorkspaceScope} from '../services/emailThreadLinks359a';
import {useGmailSessionStore,validGmailToken} from '../store/gmailSession359a';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import './deal-project-actions.css';

const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Checklist could not be saved.';
const formatDate = (date: string) => new Date(date + 'T00:00:00Z')
  .toLocaleDateString(undefined, {month:'short', day:'numeric', year:'numeric', timeZone:'UTC'});

export function DealProjectActions({dealId, editable}: {dealId: string; editable: boolean}) {
  const mode = useAuthStore(state=>state.mode);
  const org = useAuthStore(state=>state.organizationId);
  const user = useAuthStore(state=>state.user?.id);
  if (mode === 'cloud' && (!org || !user)) return null;
  const scope: ProjectActionScope = mode === 'local' ? {mode, dealId} :
    {mode, organizationId:org!, dealId};
  return <Checklist key={JSON.stringify([mode,org,user,dealId])}
    scope={scope} editable={editable} personalScope={taskScope(mode,org,user)}/>;
}

function Checklist({scope, editable, personalScope}: {
  scope: ProjectActionScope; editable: boolean; personalScope: string | null;
}) {
  const [snapshot,setSnapshot] = useState<ProjectActionSnapshot | null>(null);
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [feedback,setFeedback] = useState('');
  const [loadVersion,reload] = useState(0);
  const [editor,setEditor] = useState<{row?:ProjectAction; draft:ActionDraft} | null>(null);
  const [template,setTemplate] = useState<{kind:'phase'|'building'; name:string} | null>(null);
  const [removing,setRemoving] = useState<string | null>(null);
  const [showDone,setShowDone] = useState(false);
  const [more,setMore] = useState(false);
  const notesId = useId();
  const pending = useRef(false);
  const accountMode=useAuthStore(state=>state.mode);
  const accountOrg=useAuthStore(state=>state.organizationId);
  const accountUser=useAuthStore(state=>state.user?.id);
  const gmailScope=emailWorkspaceScope(accountMode,accountOrg,accountUser);
  const gmailMailbox=useGmailSessionStore(state=>state.mailbox);
  const gmailSessionScope=useGmailSessionStore(state=>state.scope);
  const gmailExpiry=useGmailSessionStore(state=>state.expiresAt);
  const perspective=useRolePerspectiveStore(state=>state.activePerspective);
  const showSource=!perspective&&scope.mode==='cloud'&&scope.organizationId===accountOrg&&gmailScope&&
    gmailSessionScope===gmailScope&&gmailExpiry>Date.now()&&gmailMailbox&&
    validGmailToken(gmailScope)?.mailbox===gmailMailbox;
  const sources=showSource?gmailMilestoneSources(gmailScope!,gmailMailbox!,scope.dealId):null;
  const tasks = usePersonalTaskStore(state=>state.tasks);
  const currentTaskScope = usePersonalTaskStore(state=>state.scope);
  const taskSync = usePersonalTaskStore(state=>state.syncStatus);
  const taskReady = Boolean(personalScope && personalScope === currentTaskScope &&
    (scope.mode === 'local' || taskSync === 'saved' || taskSync === 'pending'));
  const dealId = scope.dealId;
  const mode = scope.mode;
  const orgId = scope.mode === 'cloud' ? scope.organizationId : null;

  useEffect(()=>{
    let active = true;
    setLoading(true);
    setSnapshot(null);
    setError('');
    const source: ProjectActionScope = mode === 'local' ? {mode, dealId} :
      {mode, dealId, organizationId:orgId!};
    void loadProjectActions(source).then(value=>{
      if (active) setSnapshot(value);
    }).catch(reason=>{
      if (active) setError(errorMessage(reason));
    }).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  }, [mode,dealId,orgId,loadVersion]);
  useEffect(()=>{
    if (!editable) {setEditor(null); setTemplate(null); setRemoving(null);}
  },[editable]);

  async function save(rows: ProjectAction[], onSuccess?: () => void) {
    if (!editable || !snapshot || pending.current) return;
    if (rows.length > PROJECT_ACTION_LIMIT) {setError('This checklist is full.');return;}
    pending.current = true;
    setSaving(true);setError('');setFeedback('');
    try {
      setSnapshot(await saveProjectActions(scope,snapshot,rows));
      onSuccess?.();
      setFeedback('Checklist saved.');
    } catch (reason) {setError(errorMessage(reason));}
    finally {pending.current=false;setSaving(false);}
  }

  function submitAction(event: FormEvent) {
    event.preventDefault();
    if (!editor || !snapshot) return;
    const row = makeProjectAction(editor.draft,editor.row?.id,editor.row?.completed);
    void save(editor.row ? snapshot.rows.map(item=>item.id===row.id?row:item) :
      [...snapshot.rows,row], ()=>setEditor(null));
  }
  function submitTemplate(event: FormEvent) {
    event.preventDefault();
    if (!template || !snapshot) return;
    try {
      const rows = addProjectActionTemplate(snapshot.rows,template.kind,template.name);
      if (rows.length === snapshot.rows.length) {
        setTemplate(null);setError('');setFeedback('That group already has all its starter milestones.');
      } else void save(rows,()=>setTemplate(null));
    } catch (reason) {setError(errorMessage(reason));}
  }
  function promote(row: ProjectAction) {
    const store = usePersonalTaskStore.getState();
    if (!editable || row.completed || !taskReady || !personalScope || store.scope!==personalScope) return;
    const prefix = row.group === 'project' ? '' : row.groupName + ': ';
    const id = store.promoteProjectAction(personalScope,dealId,row.id,prefix+row.title,row.dueDate);
    if (id) setFeedback('Personal task added. Checklist and task can be checked off separately.');
  }

  const rows = snapshot?.rows ?? [];
  const done = rows.filter(row=>row.completed).length;
  const next = nextProjectAction(rows);
  const today = todayForProjectActions();
  const groups = new Map<string,ProjectAction[]>();
  for (const row of rows) {
    if (row.completed && !showDone) continue;
    const key = projectActionGroupKey(row);
    const group = groups.get(key);
    if (group) group.push(row); else groups.set(key,[row]);
  }
  const editDraft = (changes: Partial<ActionDraft>) => setEditor(value=>value ?
    {...value,draft:{...value.draft,...changes}} : value);
  function refresh() {
    setFeedback('');setRemoving(null);setEditor(null);setTemplate(null);reload(n=>n+1);
  }

  return <RecordCard title="Project Actions" extra={rows.length>0?<span>{done} of {rows.length} complete</span>:undefined}>
    <div className="project-actions">
      {loading && <p role="status">Loading checklist…</p>}
      {error && <div role="alert" className="project-action-error">{error}{!saving &&
        <button type="button" onClick={refresh}>Reload checklist</button>}</div>}
      {snapshot && <>
        <p className="project-action-next"><strong>Next milestone</strong>{next ?
          <><span>{next.group !== 'project' && next.groupName + ': '}{next.title}</span>
            {next.dueDate && <time dateTime={next.dueDate}>{formatDate(next.dueDate)}</time>}
            {actionDeadline(next,today) && <b className="project-action-deadline">{actionDeadline(next,today)}</b>}</> :
          <span>{rows.length ? 'All milestones complete.' : 'No milestones yet.'}</span>}</p>
        {editable && <div className="project-action-buttons" aria-label="Add project milestones">
          <button type="button" disabled={saving || rows.length>=PROJECT_ACTION_LIMIT}
            onClick={()=>{setTemplate(null);setMore(false);setEditor({draft:{...emptyProjectAction}});}}>Add milestone</button>
          <button type="button" disabled={saving || rows.length>=PROJECT_ACTION_LIMIT}
            onClick={()=>{setEditor(null);setTemplate({kind:'phase',name:''});}}>Add phase checklist</button>
          <button type="button" disabled={saving || rows.length>=PROJECT_ACTION_LIMIT}
            onClick={()=>{setEditor(null);setTemplate({kind:'building',name:''});}}>Add building checklist</button>
        </div>}
        {template && editable && <form onSubmit={submitTemplate} className="project-action-form"
          aria-label={template.kind==='phase'?'New phase checklist':'New building checklist'}>
          <label>{template.kind==='phase'?'Phase name':'Building name'}
            <input autoFocus required maxLength={PROJECT_ACTION_GROUP_LIMIT} disabled={saving} value={template.name}
              placeholder={template.kind==='phase'?'e.g. Phase 1':'e.g. Building 5'}
              onChange={event=>setTemplate({...template,name:event.target.value})}/></label>
          <MilestoneFormActions saving={saving} submit="Add starter milestones"
            submitDisabled={!template.name.trim()} onCancel={()=>setTemplate(null)}/>
        </form>}
        {editor && editable && <form onSubmit={submitAction} className="project-action-form"
          aria-label={editor.row?'Edit milestone':'New milestone'}>
          <label>Milestone<input autoFocus required maxLength={PROJECT_ACTION_TITLE_LIMIT}
            disabled={saving} value={editor.draft.title} onChange={event=>editDraft({title:event.target.value})}/></label>
          <label>Group<select disabled={saving} value={editor.draft.group}
            onChange={event=>editDraft({group:event.target.value as ActionDraft['group'],groupName:''})}>
            <option value="project">General</option><option value="phase">Phase</option>
            <option value="building">Building</option>
          </select></label>
          {editor.draft.group!=='project' && <label>Group name<input required maxLength={PROJECT_ACTION_GROUP_LIMIT}
            disabled={saving} value={editor.draft.groupName}
            onChange={event=>editDraft({groupName:event.target.value})}/></label>}
          <label>Due date<input type="date" min="1000-01-01" max="9999-12-31" disabled={saving}
            value={editor.draft.dueDate} onChange={event=>editDraft({dueDate:event.target.value})}/></label>
          {more && <label id={notesId}>Notes<textarea rows={2} maxLength={PROJECT_ACTION_NOTES_LIMIT} disabled={saving}
            value={editor.draft.notes} onChange={event=>editDraft({notes:event.target.value})}/></label>}
          <MilestoneFormActions saving={saving} submit="Save milestone"
            submitDisabled={!editor.draft.title.trim()} onCancel={()=>setEditor(null)}
            more={<RecordCreateMoreButton className="milestone-more" expanded={more} detailsId={notesId}
              disabled={saving} onToggle={()=>setMore(value=>!value)}/>}/>
        </form>}
        {done > 0 && <button type="button" aria-expanded={showDone}
          onClick={()=>setShowDone(value=>!value)}>{showDone?'Hide':'Show'} completed ({done})</button>}
        {[...groups].map(([key,items])=><section key={key} className="project-action-group">
          <h3>{actionGroupName(items[0])}<small>{items[0].group==='project'?'':items[0].group}</small></h3>
          <ul>{items.map(row=>{
            const task = taskReady && personalScope ?
              tasks.find(item=>item.id===projectActionTaskId(personalScope,dealId,row.id)) : undefined;
            const deadline = actionDeadline(row,today);
            const source=sources?.get(row.id);
            const label = (row.group === 'project' ? '' : row.groupName + ': ') + row.title;
            return <li key={row.id} className={row.completed?'is-complete':undefined}>
              <label className="project-action-row-title"><input type="checkbox" checked={row.completed}
                aria-label={'Complete '+label} disabled={!editable || saving}
                onChange={event=>{
                  const completed=event.target.checked;
                  void save(rows.map(item=>item.id===row.id?{...item,completed}:item));
                }}/><span>{row.title}</span></label>
              <div className="project-action-meta">
                {row.dueDate && <time dateTime={row.dueDate}>{formatDate(row.dueDate)}</time>}
                {deadline && <b className="project-action-deadline">{deadline}</b>}
                {row.notes && <span className="project-action-note">{row.notes}</span>}
                {source&&<a href={source} target="_blank" rel="noopener noreferrer">Open source email ↗</a>}
              </div>
              {editable && <div className="project-action-buttons">
                <button type="button" disabled={saving} aria-label={'Edit '+label}
                  onClick={()=>{setTemplate(null);setMore(Boolean(row.notes));setEditor({row,draft:{...row}});}}>Edit</button>
                {task && !task.deletedAt && <button type="button" aria-label={'Open task for '+label}
                  onClick={()=>requestTaskModal({mode:'preview',id:task.id})}>Open task</button>}
                {!task && !row.completed && taskReady && <button type="button"
                  aria-label={'Add task for '+label} onClick={()=>promote(row)}>Add to Tasks</button>}
                {task?.deletedAt && <small>Linked task removed</small>}
                {removing===row.id ? <>
                  <button type="button" disabled={saving}
                    aria-label={'Confirm remove '+label}
                    onClick={()=>void save(rows.filter(item=>item.id!==row.id),()=>{
                      setRemoving(null);if(editor?.row?.id===row.id)setEditor(null);
                    })}>Confirm remove</button>
                  <button type="button" onClick={()=>setRemoving(null)}>Keep</button>
                </> : <button type="button" disabled={saving} aria-label={'Remove '+label}
                  onClick={()=>setRemoving(row.id)}>Remove</button>}
              </div>}
            </li>;
          })}</ul>
        </section>)}
      </>}
      <div role="status">{saving?'Saving checklist…':feedback}</div>
    </div>
  </RecordCard>;
}
