import {loadProjectActions,loadProjectActionBatch} from './projectActionRepository';
import {todayForProjectActions,validActionDate,type ProjectAction} from './projectActions';

export type HomeMilestoneDeal = {id:string; name:string};
export type HomeMilestoneScope = {mode:'local'}|{mode:'cloud'; organizationId:string};
export type HomeMilestone = Pick<ProjectAction,'id'|'title'|'dueDate'|'group'|'groupName'> & {
 dealId:string; dealName:string;
};

export const HOME_MILESTONE_WINDOW=30;
export const HOME_MILESTONE_DEAL_LIMIT=320;
const BATCH_SIZE=40;

export function organizeHomeMilestones(rows:readonly HomeMilestone[],today:string){
 const cutoff=new Date(today+'T12:00:00');
 cutoff.setDate(cutoff.getDate()+HOME_MILESTONE_WINDOW);
 const end=todayForProjectActions(cutoff);
 const ordered=rows.filter(row=>row.dueDate&&validActionDate(row.dueDate)&&row.dueDate<=end)
  .sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.dealName.localeCompare(b.dealName)||
   a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
 return {
  overdue:ordered.filter(row=>row.dueDate<today),
  upcoming:ordered.filter(row=>row.dueDate>=today),
 };
}

/** Read only the listed Deal IDs, using the checklist's own RLS in cloud. */
export async function loadHomeProjectMilestones(scope:HomeMilestoneScope,
 deals:readonly HomeMilestoneDeal[],signal:AbortSignal){
 const unique=new Map(deals.map(deal=>[deal.id,deal.name]));
 const ids=Array.from(unique.keys());
 const chosen=ids.slice(0,HOME_MILESTONE_DEAL_LIMIT);
 const rows:HomeMilestone[]=[];
 let incomplete=false;
 for(let start=0;start<chosen.length&&!signal.aborted;start+=BATCH_SIZE){
  const batch=chosen.slice(start,start+BATCH_SIZE);
  const data=scope.mode==='cloud'
   ?await loadProjectActionBatch(scope.organizationId,batch,signal)
   :await Promise.all(batch.map(async dealId=>{
     try{return {dealId,rows:(await loadProjectActions({mode:'local',dealId})).rows};}
     catch{return {dealId,rows:null};}
    }));
  if(signal.aborted)break;
  for(const {dealId,rows:actions} of data){
   const dealName=unique.get(dealId);
   if(!dealName)continue;
   if(!actions){incomplete=true;continue;}
   for(const {id,title,group,groupName,dueDate,completed} of actions){
    if(!completed&&dueDate)rows.push({id,title,group,groupName,dueDate,dealId,dealName});
   }
  }
 }
 return {rows,incomplete,limited:ids.length>chosen.length};
}
