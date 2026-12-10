import {useEffect,useId,useMemo,useState} from 'react';
import {useAuthStore} from '../store/authStore';
import {useCrmStore} from '../store/crmStore';
import {useNavigationStore} from '../store/navigationStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {todayForProjectActions} from '../services/projectActions';
import {HOME_MILESTONE_WINDOW,loadHomeProjectMilestones,organizeHomeMilestones,
 type HomeMilestone,type HomeMilestoneDeal,type HomeMilestoneScope} from '../services/homeProjectMilestones';
import './home-project-milestones.css';

const firstPage=5;
const dateLabel=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});

export function HomeProjectMilestones(){
 const mode=useAuthStore(s=>s.mode);
 const org=useAuthStore(s=>s.organizationId);
 const user=useAuthStore(s=>s.user?.id);
 const preview=useRolePerspectiveStore(s=>s.activePerspective);
 const deals=useCrmStore(s=>s.projects);
 const hydrated=useCrmStore(s=>s.hydrated);
 const scope=useMemo<HomeMilestoneScope|null>(()=>mode==='local'?{mode}:
  org&&user?{mode,organizationId:org}:null,[mode,org,user]);
 const activeDeals=useMemo(()=>deals.filter(deal=>deal.stage!=='Closed Lost'&&deal.stage!=='Discarded')
  .map(({id,name})=>({id,name})),[deals]);
 if(import.meta.env.VITE_SALES_SHOP_PROJECT_ACTIONS==='0'||!scope||preview||!hydrated)return null;
 return <Milestones key={JSON.stringify([mode,org,user])} scope={scope} deals={activeDeals}/>;
}

function Milestones({scope,deals}:{scope:HomeMilestoneScope;deals:readonly HomeMilestoneDeal[]}){
 const titleId=useId();
 const openProject=useNavigationStore(s=>s.openProject);
 const [generation,setGeneration]=useState(0);
 const [today,setToday]=useState(()=>todayForProjectActions());
 const [result,setResult]=useState<{
  deals:readonly HomeMilestoneDeal[]; generation:number;
  value:Awaited<ReturnType<typeof loadHomeProjectMilestones>>|null;
 }|null>(null);
 useEffect(()=>{
  const controller=new AbortController();
  void loadHomeProjectMilestones(scope,deals,controller.signal).then(
   value=>{if(!controller.signal.aborted)setResult({deals,generation,value});},
   ()=>{if(!controller.signal.aborted)setResult({deals,generation,value:null});},
  );
  return()=>controller.abort();
 },[scope,deals,generation]);

 useEffect(()=>{
  const refresh=()=>{if(document.visibilityState==='visible')setToday(todayForProjectActions());};
  const timer=window.setInterval(refresh,60_000);
  window.addEventListener('focus',refresh);
  return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);};
 },[]);

 const fresh=result?.deals===deals&&result.generation===generation?result:null;
 const groups=useMemo(()=>fresh?.value?organizeHomeMilestones(fresh.value.rows,today):null,[fresh,today]);
 return <section className="sales-home-panel home-project-milestones" aria-labelledby={titleId}>
  <header className="sales-home-section-head">
   <div><h2 id={titleId}>Project milestones</h2><p>Deal deadlines, separate from personal tasks.</p></div>
  </header>
  {!fresh?<p role="status">Loading project milestones…</p>:!fresh.value?
   <div role="alert">Could not load project milestones. <button type="button"
    className="sales-home-text-action" onClick={()=>setGeneration(n=>n+1)}>Retry</button></div>:<>
   {fresh.value.incomplete&&<p role="status">Some deal checklists could not be read.</p>}
   {fresh.value.limited&&<p role="status">Showing only the first 320 accessible deal checklists.</p>}
   {groups&&<div className="home-project-milestone-groups">
    <MilestoneGroup title="Overdue" rows={groups.overdue} today={today} openProject={openProject}/>
    <MilestoneGroup title={'Next '+HOME_MILESTONE_WINDOW+' days'} rows={groups.upcoming}
     today={today} openProject={openProject}/>
   </div>}
  </>}
 </section>;
}

function MilestoneGroup({title,rows,today,openProject}:{
 title:string;rows:readonly HomeMilestone[];today:string;openProject:(id:string)=>void;
}){
 const groupId=useId();
 const [limit,setLimit]=useState(firstPage);
 return <section aria-labelledby={groupId}>
  <h3 id={groupId}>{title} <small>{rows.length}</small></h3>
  {!rows.length?<p>No {title==='Overdue'?'overdue':'upcoming'} milestones.</p>:<ul>
   {rows.slice(0,limit).map(row=><li key={row.dealId+':'+row.id}>
    <button type="button" className="sales-home-workitem" onClick={()=>openProject(row.dealId)}>
     <strong>{row.title}</strong>
     <small>{row.dealName}{row.group!=='project'?' · '+row.groupName:''}</small>
     <time className={'sales-home-priority'+(row.dueDate<=today?' is-due':'')} dateTime={row.dueDate}>
      {row.dueDate===today?'Due today':dateLabel.format(new Date(row.dueDate+'T12:00:00'))}
     </time>
    </button>
   </li>)}
  </ul>}
  {rows.length>limit&&<button type="button" className="sales-home-text-action"
   onClick={()=>setLimit(value=>value+firstPage)}>Show more {title==='Overdue'?'overdue':'upcoming'} milestones</button>}
 </section>;
}
