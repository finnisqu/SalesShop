import { scopedStorageKey } from '../lib/developerPlayground';
import { supabase } from '../lib/supabase';
import { validateProjectActions, type ProjectAction } from './projectActions';

export type ProjectActionScope = { mode: 'local'; dealId: string } |
  { mode: 'cloud'; organizationId: string; dealId: string };
export interface ProjectActionSnapshot { revision: string | null; rows: ProjectAction[] }
const table = 'deal_project_action_lists';
const empty = (): ProjectActionSnapshot => ({revision:null, rows:[]});
const badRead = () => new Error('This checklist could not be read. Nothing was overwritten.');
const conflict = () => new Error('The checklist changed elsewhere. Reload it before trying again.');

function decode(value: unknown): ProjectActionSnapshot {
  const record = value as {revision?:unknown; document?:{version?:unknown; rows?:unknown}};
  if (!record || typeof record.revision !== 'string' || record.document?.version !== 1 ||
      !validateProjectActions(record.document.rows)) throw badRead();
  return {revision:record.revision, rows:record.document.rows};
}
function readLocal(key: string): ProjectActionSnapshot {
  const raw = window.localStorage.getItem(key);
  if (raw === null) return empty();
  try { return decode(JSON.parse(raw)); } catch { throw badRead(); }
}
const localKey = (dealId: string) => scopedStorageKey('salesshop:deal-project-actions-v1:' + dealId);

export async function loadProjectActions(scope: ProjectActionScope): Promise<ProjectActionSnapshot> {
  if (scope.mode === 'local') return readLocal(localKey(scope.dealId));
  if (!supabase) throw badRead();
  const {data,error} = await supabase.from(table).select('revision,document')
    .eq('organization_id', scope.organizationId).eq('deal_id', scope.dealId).maybeSingle();
  if (error) throw badRead();
  return data ? decode(data) : empty();
}

export async function saveProjectActions(scope: ProjectActionScope, previous: ProjectActionSnapshot,
  rows: ProjectAction[]): Promise<ProjectActionSnapshot> {
  if (!validateProjectActions(rows)) throw new Error('Check the milestone fields and deadline. Nothing was saved.');
  const payload = {revision:crypto.randomUUID(), document:{version:1, rows}};
  if (scope.mode === 'local') {
    const key = localKey(scope.dealId);
    if (readLocal(key).revision !== previous.revision) throw conflict();
    window.localStorage.setItem(key, JSON.stringify(payload));
    return decode(payload);
  }
  if (!supabase) throw new Error('Checklist storage is unavailable. Nothing was confirmed saved.');
  const query = supabase.from(table);
  const request = previous.revision === null
    ? query.insert({...payload, organization_id:scope.organizationId, deal_id:scope.dealId})
    : query.update(payload).eq('organization_id', scope.organizationId)
      .eq('deal_id', scope.dealId).eq('revision',previous.revision);
  const {data,error} = await request.select('revision,document').maybeSingle();
  if (error?.code === '23505' || (!error && !data)) throw conflict();
  if (error || !data) throw new Error('Checklist save was not confirmed. Reload it before retrying.');
  return decode(data);
}

/** Bounded read for Home. RLS is identical to opening each Deal checklist. */
export async function loadProjectActionBatch(organizationId:string,dealIds:readonly string[],
  signal:AbortSignal):Promise<Array<{dealId:string;rows:ProjectAction[]|null}>>{
  if (!dealIds.length) return [];
  if (!supabase || dealIds.length>40) throw badRead();
  const {data,error}=await supabase.from(table).select('deal_id,revision,document')
    .eq('organization_id',organizationId).in('deal_id',dealIds).abortSignal(signal);
  if (error || !data) throw badRead();
  const allowed=new Set(dealIds);
  return data.flatMap<{dealId:string;rows:ProjectAction[]|null}>(record=>{
    if (!allowed.has(record.deal_id)) return [];
    try{return [{dealId:record.deal_id,rows:decode(record).rows}];}
    catch{return [{dealId:record.deal_id,rows:null}];}
  });
}
