import {beforeEach,describe,expect,it,vi} from 'vitest';
import {
  actionDeadline, addProjectActionTemplate, emptyProjectAction, makeProjectAction, nextProjectAction,
  validateProjectActions, validActionDate,
} from './projectActions';
import {loadProjectActions,saveProjectActions} from './projectActionRepository';
import {usePersonalTaskStore} from '../store/personalTaskStore';

const sample = (title:string,dueDate='',completed=false)=>
  makeProjectAction({...emptyProjectAction,title,dueDate},undefined,completed);

describe('Project Actions',()=>{
  beforeEach(()=>{
    const data = new Map<string,string>();
    vi.stubGlobal('window',{location:{search:''},localStorage:{
      getItem:(key:string)=>data.get(key)??null,
      setItem:(key:string,value:string)=>data.set(key,value),
    }});
    usePersonalTaskStore.getState().load(null);
  });
  it('adds phase and building templates without duplicating or replacing edited metadata',()=>{
    const phase = addProjectActionTemplate([],'phase',' Phase 1 ');
    expect(phase.map(row=>row.title)).toEqual(['Order material','Material delivery']);
    phase[0]={...phase[0],dueDate:'2027-02-28',completed:true,notes:'PO acknowledged'};
    expect(addProjectActionTemplate(phase,'phase','PHASE 1')).toEqual(phase);
    const rows = addProjectActionTemplate(phase,'building','Building 5');
    expect(rows.slice(2).map(row=>row.title)).toEqual(['Install countertops','Invoice customer','Pay installer']);
    expect(rows.every(row=>!row.dueDate||row===rows[0])).toBe(true);
    expect(validateProjectActions(rows)).toBe(true);
  });
  it('prioritizes overdue/due milestones and advances on completion',()=>{
    const undated=sample('Undated');
    const later=sample('Later','2027-04-21');
    const first=sample('First','2027-04-16');
    const complete=sample('Done','2027-01-01',true);
    expect(nextProjectAction([undated,later,first,complete])).toBe(first);
    expect(nextProjectAction([undated,later,{...first,completed:true},complete])).toBe(later);
    expect(nextProjectAction([undated,complete])).toBe(undated);
    expect(nextProjectAction([complete])).toBeUndefined();
    expect(actionDeadline(first,'2027-04-17')).toBe('Overdue');
    expect(actionDeadline(first,'2027-04-16')).toBe('Due today');
    expect(actionDeadline(complete,'2027-04-16')).toBeNull();
  });
  it('rejects impossible dates, duplicate ids, and malformed records',()=>{
    expect(validActionDate('2028-02-29')).toBe(true);
    expect(validActionDate('2027-02-29')).toBe(false);
    const row=sample('Order material');
    expect(validateProjectActions([row,row])).toBe(false);
    expect(validateProjectActions([{...row,title:'  '}])).toBe(false);
    expect(validateProjectActions([{...row,group:'building'}])).toBe(false);
    expect(validateProjectActions([{...row,unexpected:true}])).toBe(false);
  });
  it('keeps local deals isolated and refuses a stale or corrupt overwrite',async()=>{
    const a={mode:'local',dealId:'A'} as const, b={mode:'local',dealId:'B'} as const;
    const before=await loadProjectActions(a), row=sample('Pay installer');
    const saved=await saveProjectActions(a,before,[row]);
    expect(await loadProjectActions(a)).toEqual(saved);
    expect((await loadProjectActions(b)).rows).toEqual([]);
    await expect(saveProjectActions(a,before,[])).rejects.toThrow('changed elsewhere');
    window.localStorage.setItem('salesshop:deal-project-actions-v1:A','invalid');
    await expect(saveProjectActions(a,saved,[])).rejects.toThrow('could not be read');
  });
  it('creates one deliberate linked private Task and preserves its edits and tombstone',()=>{
    const scope='local:user', row=sample('Pay installer','2027-04-23');
    usePersonalTaskStore.getState().load(scope);
    const promote=()=>usePersonalTaskStore.getState().promoteProjectAction(scope,'deal-a',row.id,row.title,row.dueDate);
    expect(usePersonalTaskStore.getState().promoteProjectAction('other','deal-a',row.id,row.title)).toBeNull();
    expect(usePersonalTaskStore.getState().tasks).toEqual([]);
    const id=promote()!;
    expect(promote()).toBe(id);
    expect(usePersonalTaskStore.getState().tasks).toMatchObject([{id,dueDate:'2027-04-23',
      linked:{type:'project',id:'deal-a'}, sourceObjectId:'project-action:'+row.id}]);
    usePersonalTaskStore.getState().updateTask(id,{title:'Task title changed'});
    expect(promote()).toBe(id);
    expect(usePersonalTaskStore.getState().tasks[0].title).toBe('Task title changed');
    usePersonalTaskStore.getState().remove(id);
    expect(promote()).toBeNull();
    expect(usePersonalTaskStore.getState().tasks).toHaveLength(1);
  });
});
