import {useMemo} from 'react';
import type {Quote} from '../types/quote';
import {quoteEstimateOverview,type EstimateDestination} from '../services/quoteEstimateOverview';
import {QuoteReviewMaterialTotals} from './QuoteReviewMaterialTotals';
import {QuoteProductionBaselineControl,useQuoteProductionBaseline} from './QuoteProductionBaselineControl';
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});

export function QuoteEstimateSummary({quote,show,onArea}:{quote:Quote;show:boolean;
 onArea:(areaId:string|null,kind:EstimateDestination)=>void}){
 const baseline=useQuoteProductionBaseline(quote);
 const estimate=useMemo(()=>show?quoteEstimateOverview(baseline.estimatedQuote):null,[baseline.estimatedQuote,show]);
 if(!estimate)return null;
 const value=(n:number|undefined)=>n===undefined?'Incomplete':currency.format(n);
 return <details className="qq-estimate-summary" aria-label="Private quote estimate">
  <summary><strong>Private estimate{baseline.estimating?' · baseline preview':''}</strong><span>{value(estimate.knownCost)} {baseline.estimating?'preview cost':'known cost'} · {
   estimate.marginPercent===undefined?'margin incomplete':estimate.marginPercent.toFixed(1)+'% estimated margin'}
   {estimate.findings.length?' · '+estimate.findings.length+' to review':''}</span></summary>
  <div className="qq-estimate-body">
   <div className="qq-estimate-metrics">
    <div><small>Customer total</small><strong>{value(estimate.total)}</strong></div>
    <div><small>Sales before tax</small><strong>{value(estimate.sales)}</strong></div>
    <div><small>{baseline.estimating?'Preview cost':estimate.complete?'Entered cost':'Known cost (partial)'}</small><strong>{value(estimate.knownCost)}</strong></div>
    <div><small>Estimated spread</small><strong>{value(estimate.spread)}</strong></div>
    <div><small>Estimated margin</small><strong>{estimate.marginPercent===undefined?'Incomplete':estimate.marginPercent.toFixed(1)+'%'}</strong></div>
   </div>
   <p>Material buying {value(estimate.material)} · Shop / install {value(estimate.production)} · Other and line costs {value(estimate.remaining)}.
    {estimate.measured>0?' '+estimate.covered+'/'+estimate.measured+' measured Areas have cost inputs covered.':''}
    {' '}{baseline.estimating?'Includes temporary production assumptions; not saved yet. ':''}Estimates reflect entered inputs, including any entered overhead; unentered overhead is not assumed. Tax is excluded from margin. Nothing here changes customer prices.</p>
   <QuoteProductionBaselineControl baseline={baseline}/>
   <QuoteReviewMaterialTotals quote={quote}/>
   {!!estimate.findings.length&&<div className="qq-estimate-findings"><strong>Estimating advisories</strong>
    {estimate.findings.map(f=><button type="button" key={f.id} onClick={()=>onArea(f.areaId,f.destination)}>
     <span><strong>{f.areaId?quote.sections.find(a=>a.id===f.areaId)?.title+' · ':''}{f.label}</strong><small>{f.detail}</small></span>
     <span aria-hidden="true">›</span></button>)}
    <small>These are private estimating reminders, not new issuing requirements.</small>
   </div>}
  </div>
 </details>;
}
