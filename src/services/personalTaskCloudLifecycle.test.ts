import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {PersonalTask} from '../store/personalTaskStore';
import {usePersonalTaskStore} from '../store/personalTaskStore';
import {requestPersonalTaskCloudRetry,startPersonalTaskCloudSync} from './personalTaskCloudSync';

type ReadResult={data:{document:unknown}|null;error:unknown};
type WriteResult={error:unknown};
type WritePayload={owner_id:string;document_key:string;document:{schemaVersion:number;tasks:PersonalTask[]}};
const mock=vi.hoisted(()=>({
 read:vi.fn<()=>Promise<ReadResult>>(),
 write:vi.fn<(payload:WritePayload,options:{onConflict:string})=>Promise<WriteResult>>(),
 filters:[] as Array<[string,string]>,
 tables:[] as string[],
}));
vi.mock('../lib/supabase',()=>({supabase:{
 from(table:string){
  mock.tables.push(table);
  return{
   select(){
    const query={
     eq(key:string,value:string){mock.filters.push([key,value]);return query;},
     maybeSingle:mock.read,
    };
    return query;
   },
   upsert:mock.write,
  };
 },
}}));

const scope='org:fixture-a:user:fixture-user';
const otherScope='org:fixture-b:user:fixture-user';
const stamp='2026-12-01T12:00:00.000Z';
const task=(id:string,workspaceScope=scope,patch:Partial<PersonalTask>={}):PersonalTask=>({
 id,title:id,workspaceScope,createdAt:stamp,updatedAt:stamp,...patch,
});
const row=(tasks:PersonalTask[]):ReadResult=>({data:{document:{schemaVersion:1,tasks}},error:null});
const absent:ReadResult={data:null,error:null};
const failure:ReadResult={data:null,error:new Error('Synthetic offline failure')};
const state=()=>usePersonalTaskStore.getState();
function deferred<T>(){
 let resolve!:(value:T)=>void;
 const promise=new Promise<T>(r=>{resolve=r;});
 return {promise,resolve};
}
let browser:EventTarget;
let page:EventTarget&{visibilityState:string};
let storage:Map<string,string>;
let cleanups:Array<()=>void>;
const flush=()=>vi.advanceTimersByTimeAsync(0);
const debounce=()=>vi.advanceTimersByTimeAsync(650);
const start=()=>{
 const cleanup=startPersonalTaskCloudSync(scope,'fixture-user');
 cleanups.push(cleanup);
 return cleanup;
};
const local=(tasks:PersonalTask[])=>usePersonalTaskStore.setState({scope,tasks,syncStatus:'local',syncError:null});
beforeEach(()=>{
 vi.useFakeTimers();vi.setSystemTime(new Date(stamp));
 mock.read.mockReset().mockResolvedValue(absent);
 mock.write.mockReset().mockResolvedValue({error:null});
 mock.filters.length=0;mock.tables.length=0;
 storage=new Map();
 browser=Object.assign(new EventTarget(),{localStorage:{
  getItem:(key:string)=>storage.get(key)??null,
  setItem:(key:string,value:string)=>storage.set(key,value),
 }});
 page=Object.assign(new EventTarget(),{visibilityState:'visible'});
 vi.stubGlobal('window',browser);vi.stubGlobal('document',page);
 cleanups=[];local([]);
});
afterEach(()=>{
 for(const stop of cleanups)stop();
 vi.clearAllTimers();vi.useRealTimers();vi.unstubAllGlobals();
 usePersonalTaskStore.setState({scope:null,tasks:[],syncStatus:'local',syncError:null});
});

describe('Private task sync lifecycle (synthetic network, real store)',()=>{
 it('uploads the first local document when there is no existing row',async()=>{
  local([task('draft')]);start();await flush();
  expect(state().syncStatus).toBe('pending');
  await debounce();
  expect(mock.write).toHaveBeenCalledTimes(1);
  expect(mock.write.mock.calls[0]).toEqual([{
   owner_id:'fixture-user',document_key:'tasks',document:{schemaVersion:1,tasks:[task('draft')]},
  },{onConflict:'owner_id,document_key'}]);
  expect(mock.filters).toEqual([
   ['owner_id','fixture-user'],['document_key','tasks'],
   ['owner_id','fixture-user'],['document_key','tasks'],
  ]);
  expect(new Set(mock.tables)).toEqual(new Set(['private_documents']));
  expect(state().syncStatus).toBe('saved');
 });
 it('merges remote and local work while retaining another workspace in the outgoing document only',async()=>{
  const other=task('other-company',otherScope);
  const remote=task('remote');
  mock.read.mockResolvedValue(row([other,remote]));
  local([task('local-draft')]);start();await flush();await debounce();
  expect(state().tasks.map(t=>t.id)).toEqual(['local-draft','remote']);
  expect(mock.write.mock.calls[0][0].document.tasks).toEqual([other,task('local-draft'),remote]);
  expect(state().syncStatus).toBe('saved');
 });
 it.each([
  {schemaVersion:2,tasks:[task('newer-schema',otherScope)]},
  {schemaVersion:1,tasks:[task('valid'),null]},
  {schemaVersion:1,tasks:'invalid'},
  null,
 ])('does not overwrite an unreadable cloud row: %j',async(document)=>{
  local([task('local-draft')]);
  mock.read.mockResolvedValue({data:{document},error:null});
  start();await flush();
  expect(state().syncStatus).toBe('error');
  expect(state().syncError).toContain('unreadable');
  expect(state().tasks).toEqual([task('local-draft')]);
  requestPersonalTaskCloudRetry(scope);await debounce();
  expect(state().syncStatus).toBe('error');
  expect(mock.write).not.toHaveBeenCalled();
  expect(state().tasks).toEqual([task('local-draft')]);
 });
 it('also refuses an unreadable document encountered immediately before upload',async()=>{
  mock.read.mockResolvedValueOnce(row([]))
   .mockResolvedValue({data:{document:{schemaVersion:2,tasks:[]}},error:null});
  start();await flush();
  expect(state().syncStatus).toBe('saved');
  const id=state().createTask('Unsynced edit');
  await debounce();
  expect(mock.write).not.toHaveBeenCalled();
  expect(state().syncStatus).toBe('error');
  expect(state().tasks.find(t=>t.id===id)?.title).toBe('Unsynced edit');
 });
 it('throttles automatic reconnects but allows an explicit retry for the active scope',async()=>{
  local([task('offline-draft')]);mock.read.mockResolvedValue(failure);
  start();await flush();expect(state().syncStatus).toBe('error');
  browser.dispatchEvent(new Event('online'));await debounce();
  expect(mock.read).toHaveBeenCalledTimes(2);
  expect(state().syncStatus).toBe('error');
  page.dispatchEvent(new Event('visibilitychange'));await debounce();
  requestPersonalTaskCloudRetry(otherScope);await debounce();
  expect(mock.read).toHaveBeenCalledTimes(2);
  mock.read.mockResolvedValue(absent);
  requestPersonalTaskCloudRetry(scope);expect(state().syncStatus).toBe('pending');
  await debounce();
  expect(mock.read).toHaveBeenCalledTimes(3);
  expect(mock.write).toHaveBeenCalledTimes(1);
  expect(state().syncStatus).toBe('saved');
  expect(state().tasks).toEqual([task('offline-draft')]);
 });
 it('ignores a delayed initial-load failure after the active workspace changes',async()=>{
  const late=deferred<ReadResult>();
  mock.read.mockReturnValueOnce(late.promise);
  start();
  usePersonalTaskStore.setState({scope:otherScope,tasks:[task('new',otherScope)],syncStatus:'saved',syncError:null});
  late.resolve(failure);await flush();
  expect(state().syncStatus).toBe('saved');expect(state().syncError).toBeNull();
  expect(state().tasks).toEqual([task('new',otherScope)]);
  expect(mock.write).not.toHaveBeenCalled();
 });
 it('ignores a delayed write failure and queued retry after a workspace switch',async()=>{
  const late=deferred<WriteResult>();
  mock.write.mockReturnValueOnce(late.promise);
  start();await flush();
  state().createTask('Old workspace edit');await debounce();
  expect(mock.write).toHaveBeenCalledTimes(1);
  state().createTask('Old queued edit');await debounce();
  usePersonalTaskStore.setState({scope:otherScope,tasks:[task('new',otherScope)],syncStatus:'saved',syncError:null});
  late.resolve({error:new Error('Old write failed')});await flush();
  requestPersonalTaskCloudRetry(scope);browser.dispatchEvent(new Event('online'));
  await debounce();
  expect(mock.write).toHaveBeenCalledTimes(1);
  expect(state().syncStatus).toBe('saved');expect(state().syncError).toBeNull();
  expect(state().tasks).toEqual([task('new',otherScope)]);
 });
 it('keeps the pending banner when an older write fails and then saves the latest edit',async()=>{
  const late=deferred<WriteResult>();
  mock.write.mockReturnValueOnce(late.promise);
  start();await flush();
  const id=state().createTask('First edit')!;
  await debounce();expect(mock.write).toHaveBeenCalledTimes(1);
  state().updateTask(id,{title:'Latest edit'});await debounce();
  expect(state().syncStatus).toBe('pending');
  late.resolve({error:new Error('Older request failed')});await flush();
  expect(state().syncStatus).toBe('pending');
  await debounce();
  expect(mock.write).toHaveBeenCalledTimes(2);
  expect(mock.write.mock.calls[1][0].document.tasks[0].title).toBe('Latest edit');
  expect(state().syncStatus).toBe('saved');
 });
 it('cancels pending work and removes retry listeners during cleanup',async()=>{
  const stop=start();await flush();
  state().createTask('Queued edit');stop();
  requestPersonalTaskCloudRetry(scope);
  browser.dispatchEvent(new Event('online'));page.dispatchEvent(new Event('visibilitychange'));
  await debounce();
  expect(mock.write).not.toHaveBeenCalled();
  expect(mock.read).toHaveBeenCalledTimes(1);
 });
});
