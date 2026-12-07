import {marginTarget,type ProfitabilityRow,type EstimateDestination,quoteEstimateOverview} from '../services/quoteEstimateOverview';
import './quote-profitability.css';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const money=(value:number|undefined)=>value===undefined?'—':currency.format(value);
const percent=(value:number|undefined)=>value===undefined?'—':value.toFixed(1)+'%';
type Estimate=ReturnType<typeof quoteEstimateOverview>;
export type ProfitabilityNavigation=(areaId:string|null,kind:EstimateDestination)=>void;
export function parseTargetMargin(value:string){
 if(!value.trim())return undefined;
 const percent=Number(value);
 return Number.isFinite(percent)&&percent>=0&&percent<=95?percent/100:undefined;
}
const gap=(value:number|undefined)=>value===undefined?'—':value>0?'+'+money(value):value<0?'−'+money(-value):'At target';
function areaTarget(row:ProfitabilityRow,projectTarget:number|undefined){
 return row.targetMargin!==undefined?row.targetMargin:projectTarget;
}
export function QuoteProfitabilityPanel({estimate,margin,setMargin,preview=false,onArea,targetLabel='Project target margin percent'}:{
 estimate:Estimate;margin:string;setMargin:(value:string)=>void;preview?:boolean;onArea?:ProfitabilityNavigation;targetLabel?:string;
}){
 const target=parseTargetMargin(margin),suggestion=marginTarget(estimate,target);
 const parts=[
  {label:'Material',value:estimate.material,kind:'material'},
  {label:'Shop / fabrication',value:estimate.shop,kind:'shop'},
  {label:'Installation',value:estimate.install,kind:'install'},
  {label:'Sinks',value:estimate.sinks,kind:'sink'},
  {label:'Other',value:estimate.otherCosts,kind:'other'},
 ];
 const positiveProfit=estimate.spread!==undefined&&estimate.spread>0?estimate.spread:0;
 const total=parts.reduce((n,p)=>n+Math.max(0,p.value),0)+positiveProfit;
 return <section className="qq-profit" aria-label="Private profitability">
  <header><div><strong>Project profitability</strong><small>PRIVATE · before tax{preview?' · temporary baseline':''}</small></div>
   <span className={'qq-profit-status'+(estimate.complete?' is-complete':'')}>
    {estimate.complete?'Cost inputs covered':estimate.tracked?'Partial costs':'No estimate yet'}
   </span></header>
  <div className="qq-profit-metrics" aria-label="Project profitability totals">
   <div><small>Sales before tax</small><strong>{money(estimate.sales)}</strong></div>
   <div><small>{preview?'Preview cost':estimate.complete?'Estimated cost':'Known cost (partial)'}</small><strong>{money(estimate.knownCost)}</strong></div>
   <div><small>Estimated gross profit</small><strong className={estimate.spread!==undefined&&estimate.spread<0?'qq-profit-negative':''}>{money(estimate.spread)}</strong></div>
   <div><small>Estimated margin</small><strong data-testid="quote-project-margin" className={estimate.marginPercent!==undefined&&estimate.marginPercent<0?'qq-profit-negative':''}>{percent(estimate.marginPercent)}</strong></div>
  </div>
  <div className="qq-profit-breakdown">
   {total>0&&<div className="qq-profit-bar" aria-hidden="true">
    {parts.filter(p=>p.value>0).map(p=><span key={p.kind} data-kind={p.kind} style={{flexGrow:p.value,flexBasis:0}}/>)}
    {positiveProfit>0&&<span data-kind="profit" style={{flexGrow:positiveProfit,flexBasis:0}}/>}
   </div>}
   <div className="qq-profit-legend">{parts.map(p=><span key={p.kind}><i data-kind={p.kind}/>{p.label} <strong>{money(p.value)}</strong></span>)}
    {positiveProfit>0&&<span><i data-kind="profit"/>Estimated profit <strong>{money(positiveProfit)}</strong></span>}</div>
   <small>{estimate.complete?'Estimated costs and positive profit':'Known costs only — missing costs are not $0'}. {estimate.measured>0?estimate.covered+'/'+estimate.measured+' measured Areas covered. ':''}
    Customer total {money(estimate.total)} includes {money(estimate.tax)} tax.</small>
  </div>
  <div className="qq-profit-target">
   <label>Target margin %<input aria-label={targetLabel} type="number" min="0" max="95" step=".5" value={margin} onChange={e=>setMargin(e.target.value)}/></label>
   <div><small>Target sales before tax</small><strong data-testid="quote-target-sales">{money(suggestion?.sales)}</strong></div>
   <div><small>{suggestion&&suggestion.difference<0?'Above target by':'Increase to reach target'}</small><strong>{suggestion?money(Math.abs(suggestion.difference)):'—'}</strong></div>
   {!suggestion&&<small className="qq-profit-target-note">{target===undefined?'Enter a target from 0–95%.':'Complete private costs to calculate a target.'}</small>}
  </div>
  {estimate.rows.length>0&&<details className="qq-profit-areas">
   <summary>Area profitability <small>{estimate.rows.length} {estimate.rows.length===1?'row':'rows'} · before tax</small></summary>
   <div className="qq-profit-scroll"><table aria-label="Area profitability">
    <thead><tr><th scope="col">Area</th><th scope="col">Sales</th><th scope="col">Cost</th><th scope="col">Profit</th><th scope="col">Margin</th><th scope="col">Target %</th><th scope="col">Target sales</th><th scope="col">Price difference</th></tr></thead>
    <tbody>{estimate.rows.map(row=>{
     const rowMargin=areaTarget(row,target),rowTarget=marginTarget(row,rowMargin);
     return <tr key={row.areaId??'general'}><th scope="row">{onArea?<button type="button" onClick={()=>onArea(row.areaId,'price')}>{row.label}</button>:row.label}
      {row.missingCostItems.length>0&&<small className="qq-profit-negative">Incomplete</small>}</th>
      <td>{money(row.sales)}</td><td>{row.tracked?money(row.knownCost):'—'}{row.tracked&&!row.complete?' *':''}</td>
      <td>{money(row.spread)}</td><td>{percent(row.marginPercent)}</td><td>{rowMargin!==undefined?percent(rowMargin*100):'—'}{row.targetMargin!==undefined?' †':''}</td>
      <td>{money(rowTarget?.sales)}</td><td className={rowTarget&&rowTarget.difference>0?'qq-profit-negative':''}>{gap(rowTarget?.difference)}</td></tr>;
    })}</tbody>
   </table></div><small>* Partial known cost. † Area-specific target overrides the project comparison target. Positive difference means more selling revenue is needed. Area suggestions are independent, not allocations of the project target.</small>
  </details>}
  <p>Suggestions use entered and estimated costs only; unentered overhead is not assumed. They never change saved prices, taxes, or rounding. Review current supplier pricing before relying on an estimate.</p>
  {!!estimate.findings.length&&<div className="qq-profit-findings"><strong>Estimating advisories</strong>
   {estimate.findings.map(f=>{
    const row=estimate.rows.find(r=>r.areaId===f.areaId);
    const content=<><span><strong>{f.areaId&&row?row.label+' · ':''}{f.label}</strong><small>{f.detail}</small></span>{onArea&&<span aria-hidden="true">›</span>}</>;
    return onArea?<button type="button" key={f.id} onClick={()=>onArea(f.areaId,f.destination)}>{content}</button>:
     <div key={f.id}>{content}</div>;
   })}
   <small>Private advisory only; these are not new issuing requirements.</small>
  </div>}
 </section>;
}
