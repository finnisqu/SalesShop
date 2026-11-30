/** Validated device-local sort preference for Records worktables.
 * Unknown columns and corrupt saved settings fall back to the current view.
 * This is a presentation preference, never CRM record data.
 */
export interface WorktableSortPreference{key:string;reverse:boolean;}
/** CRM entity creation is the default; workflow-specific tables retain their own order. */
export function connectionDirectoryDefaultSort(tableKey:string):WorktableSortPreference{
 if(['companies','people','deals'].includes(tableKey))return {key:'created',reverse:true};
 if(tableKey==='activity')return {key:'occurred',reverse:true};
 if(tableKey==='documents'||tableKey==='pages')return {key:'updated',reverse:true};
 return {key:tableKey==='tasks'?'due':'name',reverse:false};
}
export function worktableStoredSort(
 raw:string|null,fallback:WorktableSortPreference,available:readonly string[],
 migrateLegacyNameDefault=false,
):WorktableSortPreference{
 if(!raw)return fallback;
 try{
  const value:unknown=JSON.parse(raw);
  if(!value||typeof value!=='object'||Array.isArray(value))return fallback;
  const candidate=value as Partial<WorktableSortPreference>&{version?:number};
  if(typeof candidate.key!=='string'||!available.includes(candidate.key)||
    typeof candidate.reverse!=='boolean')return fallback;
  // Earlier builds wrote the default name-ascending sort even without user
  // interaction. Migrate that ambiguous legacy value once, without touching
  // a selected named view or a non-default sort. New explicit sorts are v2.
  if(migrateLegacyNameDefault&&fallback.key==='created'&&candidate.version!==2&&
    candidate.key==='name'&&!candidate.reverse)return fallback;
  return {key:candidate.key,reverse:candidate.reverse};
 }catch{return fallback;}
}
