import {useMemo,useState} from 'react';
import type {Quote} from '../types/quote';
import {quoteEstimateOverview,type EstimateDestination} from '../services/quoteEstimateOverview';
import {QuoteReviewMaterialTotals} from './QuoteReviewMaterialTotals';
import {QuoteProductionBaselineControl,useQuoteProductionBaseline} from './QuoteProductionBaselineControl';
import {QuoteProfitabilityPanel} from './QuoteProfitabilityPanel';
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});

export function QuoteEstimateSummary({quote,show,onArea}:{quote:Quote;show:boolean;
 onArea:(areaId:string|null,kind:EstimateDestination)=>void}){
 const baseline=useQuoteProductionBaseline(quote);
 const [margin,setMargin]=useState('30');
 const estimate=useMemo(()=>show?quoteEstimateOverview(baseline.estimatedQuote):null,[baseline.estimatedQuote,show]);
 if(!estimate)return null;
 const value=(n:number|undefined)=>n===undefined?'Incomplete':currency.format(n);
 return <details className="qq-estimate-summary" aria-label="Private quote estimate">
  <summary><strong>Private estimate{baseline.estimating?' · baseline preview':''}</strong><span>{value(estimate.knownCost)} {baseline.estimating?'preview cost':'known cost'} · {
   estimate.marginPercent===undefined?'margin incomplete':estimate.marginPercent.toFixed(1)+'% estimated margin'}
   {estimate.findings.length?' · '+estimate.findings.length+' to review':''}</span></summary>
  <div className="qq-estimate-body">
   <QuoteProfitabilityPanel estimate={estimate} margin={margin} setMargin={setMargin} preview={baseline.estimating} onArea={onArea}/>
   <QuoteProductionBaselineControl baseline={baseline}/>
   <QuoteReviewMaterialTotals quote={quote}/>
  </div>
 </details>;
}
