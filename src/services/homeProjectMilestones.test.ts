import {beforeEach,describe,expect,it,vi} from 'vitest';
import {loadHomeProjectMilestones,organizeHomeMilestones,type HomeMilestone} from './homeProjectMilestones';
import {loadProjectActions,loadProjectActionBatch} from './projectActionRepository';
import type {ProjectAction} from './projectActions';

vi.mock('./projectActionRepository',()=>({loadProjectActions:vi.fn(),loadProjectActionBatch:vi.fn()}));
const signal=()=>new AbortController().signal;
const deal=(id:string)=>({id,name:'Deal '+id});
const action=(title:string,dueDate:string,completed=false):ProjectAction=>
 ({id:title,title,dueDate,completed,group:'building',groupName:'Building 5',notes:'never shown on Home'});
const row=(title:string,date:string,dealId='A'):HomeMilestone=>{
 const {id,group,groupName,dueDate}=action(title,date);
 return {id,title,dueDate,group,groupName,dealId,dealName:'Deal '+dealId};
};

beforeEach(()=>vi.resetAllMocks());
describe('Home project milestones',()=>{
 it('separates overdue from today and the next 30 calendar days, ordered by deadline',()=>{
  const result=organizeHomeMilestones([
   row('Upcoming','2027-01-02'),row('Edge','2027-01-09'),
   row('Past','2026-12-02'),row('Today','2026-12-10'),row('Beyond','2027-01-10'),
   row('First missed','2026-11-20'),row('Invalid','2026-02-30'),row('Undated',''),
  ],'2026-12-10');
  expect(result.overdue.map(x=>x.title)).toEqual(['First missed','Past']);
  expect(result.upcoming.map(x=>x.title)).toEqual(['Today','Upcoming','Edge']);
 });

 it('scopes cloud reads and returns no completed, undated, unknown, or note data',async()=>{
  vi.mocked(loadProjectActionBatch).mockResolvedValue([
   {dealId:'A',rows:[action('Install','2026-12-09'),action('Cut','2026-12-10',true),action('Unscheduled','')]},
   {dealId:'B',rows:[action('Deliver','2026-12-10')]},
   {dealId:'C',rows:[action('Unknown','2026-12-10')]},
   {dealId:'D',rows:null},
  ]);
  const abort=signal();
  const result=await loadHomeProjectMilestones({mode:'cloud',organizationId:'org-X'},
   [deal('A'),deal('A'),deal('B'),deal('D')],abort);
  expect(loadProjectActionBatch).toHaveBeenCalledWith('org-X',['A','B','D'],abort);
  expect(loadProjectActions).not.toHaveBeenCalled();
  expect(result.rows).toEqual([row('Install','2026-12-09'),row('Deliver','2026-12-10','B')]);
  expect(result.incomplete).toBe(true);
  expect(result.limited).toBe(false);
 });

 it('bounds the cloud requests, warning when not all checklists were included',async()=>{
  vi.mocked(loadProjectActionBatch).mockResolvedValue([]);
  const deals=Array.from({length:321},(_,i)=>deal(String(i)));
  const result=await loadHomeProjectMilestones({mode:'cloud',organizationId:'org-X'},deals,signal());
  expect(loadProjectActionBatch).toHaveBeenCalledTimes(8);
  expect(vi.mocked(loadProjectActionBatch).mock.calls.every(([,ids])=>ids.length===40)).toBe(true);
  expect(result.limited).toBe(true);
 });

 it('reads exact local checklist IDs and skips invalid docs without hiding valid ones',async()=>{
  vi.mocked(loadProjectActions).mockResolvedValueOnce({revision:'1',rows:[action('Deliver','2026-12-10')]})
   .mockRejectedValueOnce(new Error('bad data'));
  const result=await loadHomeProjectMilestones({mode:'local'},[deal('A'),deal('B')],signal());
  expect(loadProjectActions).toHaveBeenNthCalledWith(1,{mode:'local',dealId:'A'});
  expect(loadProjectActions).toHaveBeenNthCalledWith(2,{mode:'local',dealId:'B'});
  expect(result.rows).toEqual([row('Deliver','2026-12-10')]);
  expect(result.incomplete).toBe(true);
 });

 it('does not read after cancellation',async()=>{
  const controller=new AbortController();controller.abort();
  await loadHomeProjectMilestones({mode:'cloud',organizationId:'org-X'},[deal('A')],controller.signal);
  expect(loadProjectActionBatch).not.toHaveBeenCalled();
 });
});
