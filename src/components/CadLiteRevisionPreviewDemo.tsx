import {useState} from 'react';
import {planCadTakeoffRevision,type CadRevisionTop,type CadTakeoffRevision} from '../services/cadTakeoffRevisionPlan';
import './cad-lite-revision-preview-demo.css';

const top=(member:string,areaId:string,lengthIn:number,widthIn=25.5):CadRevisionTop=>({
  layoutId:'layout-kitchen',areaId,pieceIds:[member],lengthIn,widthIn,count:2,
});
const island:CadRevisionTop={
  ...top('stone-island-a','area-island',81.997),
  pieceIds:['stone-island-a','stone-island-b'],
  seams:[{kind:'cut',axis:'length',offsetIn:31.247}],
};
const perimeter=top('stone-perimeter','area-perimeter',96);
const ledge=top('stone-ledge','area-breakfast',48,14);
const vanity=top('stone-vanity','area-bath',42,22);
const baseline:CadTakeoffRevision={
  drawingId:'saved-kitchen-remodel',revision:3,unsupportedCount:0,tops:[island,perimeter,ledge],
};
const revised:CadTakeoffRevision={
  ...baseline,revision:4,tops:[perimeter,vanity,{...island,lengthIn:81.998}],
};
const scenarios={
  revised:{label:'New revision',candidate:revised,quoteState:'draft'},
  resend:{label:'Resend the same revision',candidate:{...baseline,tops:[ledge,perimeter,island]},quoteState:'draft'},
  issued:{label:'Try an issued quote',candidate:revised,quoteState:'not-draft'},
  copy:{label:'Send a different saved drawing',candidate:{...revised,drawingId:'saved-kitchen-copy'},quoteState:'draft'},
  unsupported:{label:'Send unsupported geometry',candidate:{...revised,unsupportedCount:1},quoteState:'draft'},
  older:{label:'Send an older revision',candidate:{...baseline,revision:2},quoteState:'draft'},
} as const;
const reasons={
  'not-draft':'Issued quotes cannot be changed. Compare against a draft instead.',
  'invalid-source':'This revision does not have reliable drawing and piece IDs.',
  'unsupported-source':'This revision contains geometry that cannot be compared safely. No missing pieces were inferred.',
  'different-drawing':'This is a different saved drawing. It cannot replace takeoffs from the original.',
  'older-revision':'This revision is older than the one already on the draft.',
  'conflicting-revision':'This revision number matches but the measurements differ. Save a new revision before comparing.',
} as const;
const areas={
  'area-island':'Island','area-perimeter':'Perimeter','area-breakfast':'Breakfast ledge','area-bath':'Bath vanity',
} as const;
const titles={
  'stone-island-a':'Island top','stone-perimeter':'Perimeter top','stone-ledge':'Breakfast ledge','stone-vanity':'Bath vanity',
} as const;
const states={added:'Added',changed:'Changed',removed:'Removed',unchanged:'Unchanged'} as const;
type Scenario=keyof typeof scenarios;
const areaName=(id:string)=>areas[id as keyof typeof areas]??'Sample area';
const topName=(ids:readonly string[])=>ids.map(id=>titles[id as keyof typeof titles]).find(Boolean)??'Sample top';

function Size({top,label}:{top:CadRevisionTop;label:string}){
  return <div className="cad-revision-demo-size">
    <strong>{label}</strong>
    <span>{areaName(top.areaId)} · {top.lengthIn} × {top.widthIn} in · Qty {top.count}</span>
    {!!top.seams?.length&&<ul aria-label="Seam references">
      {top.seams.map(s=><li key={JSON.stringify(s)}>{s.kind==='cut'?'Cut seam':'Planned seam'} at {s.offsetIn} in along {s.axis}</li>)}
    </ul>}
  </div>;
}

export default function CadLiteRevisionPreviewDemo(){
  const [scenario,setScenario]=useState<Scenario>('revised');
  const {candidate,quoteState}=scenarios[scenario];
  const plan=planCadTakeoffRevision(baseline,candidate,quoteState);
  const entryCounts=plan.kind==='blocked'?null:Object.keys(states).map(state=>({
    state:state as keyof typeof states,count:plan.entries.filter(entry=>entry.change===state).length,
  }));
  return <section aria-labelledby="cad-revision-demo-heading" className="cad-revision-demo">
    <header>
      <h2 id="cad-revision-demo-heading">Drawing revision preview</h2>
      <p>Synthetic demo only. No drawings, quotes, or prices are changed.</p>
    </header>
    <label className="cad-revision-demo-scenario">Sample scenario
      <select value={scenario} onChange={e=>setScenario(e.target.value as Scenario)}>
        {Object.entries(scenarios).map(([value,sample])=><option key={value} value={value}>{sample.label}</option>)}
      </select>
    </label>
    <p className="cad-revision-demo-context">Sample {quoteState==='draft'?'draft':'issued quote'} · Saved revision {baseline.revision} → incoming revision {candidate.revision}</p>
    {plan.kind==='blocked' ? <p role="status" className="cad-revision-demo-notice">{reasons[plan.reason]}</p> : <>
      <p role="status" className="cad-revision-demo-notice">
        {plan.kind==='same-revision'?'Already on this revision. No changes.':
          entryCounts?.map(({state,count})=>states[state]+': '+count).join(' · ')}
      </p>
      {plan.kind==='review'&&<>
        <p>One top can contain several cut pieces. Seams are references, not additional takeoff rows.</p>
        <ul className="cad-revision-demo-list" aria-label="Takeoff comparison">
          {[...plan.entries].sort((a,b)=>order(a.change)-order(b.change)).map(entry=>{
            const row=entry.after??entry.before;
            if(!row)return null;
            return <li key={entry.key}>
              <h3>{topName(row.pieceIds)} <span>{states[entry.change]}</span></h3>
              {entry.change==='changed'?<>
                {entry.before&&<Size top={entry.before} label="Before"/>}
                {entry.after&&<Size top={entry.after} label="After"/>}
              </>:<Size top={row} label={entry.change==='removed'?'Before':'Incoming'}/>}
            </li>;
          })}
        </ul>
      </>}
    </>}
  </section>;
}

const order=(state:keyof typeof states)=>['changed','added','removed','unchanged'].indexOf(state);
