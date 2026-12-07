import {useState} from 'react';
import type {Quote} from '../types/quote';
import {BASELINE_PRODUCTION_RATES,MAX_PRODUCTION_RATE,planQuoteProductionBaseline,validBaselineRate} from '../services/quoteProductionBaseline';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {useQuoteStore} from '../store/quoteStore';
import './quote-pricing-scenarios.css';
function optionalNumber(value:string){if(!value.trim())return undefined;const n=Number(value);return Number.isFinite(n)&&n>=0?n:undefined;}
export function useQuoteProductionBaseline(quote:Quote){
 const [shop,setShop]=useState(String(BASELINE_PRODUCTION_RATES.shop.toFixed(2)));
 const [install,setInstall]=useState(String(BASELINE_PRODUCTION_RATES.install.toFixed(2)));
 const [preview,setPreview]=useState(false);
 const [saved,setSaved]=useState<{after:Quote;entry:Quote}|null>(null);
 const [message,setMessage]=useState('');
 const topEntry=useQuoteStore(s=>s.undoStacks[quote.id]?.at(-1));
 const rates={shop:optionalNumber(shop)??NaN,install:optionalNumber(install)??NaN};
 const valid=validBaselineRate(rates.shop)&&validBaselineRate(rates.install);
 const plan=valid?planQuoteProductionBaseline(quote,rates):null;
 const estimating=Boolean(preview&&plan?.areaCount);
 const editable=quoteIsCommerciallyEditable(quote)&&quote.documentType!=='pricing-schedule';
 const save=()=>{
  if(!preview||!editable||!plan?.areaCount)return;
  const store=useQuoteStore.getState();
  const count=store.saveProductionBaseline(quote.id,rates,quote);
  if(!count){setMessage('No costs were saved. Reopen the estimate and check your access to this draft.');return;}
  const next=useQuoteStore.getState();
  const after=next.quotes.find(q=>q.id===quote.id),entry=next.undoStacks[quote.id]?.at(-1);
  if(after&&entry)setSaved({after,entry});
  setMessage('Saved missing production rates in '+count+(count===1?' area.':' areas.')+' Selling prices are unchanged.');
  setPreview(false);
 };
 const undo=()=>{
  if(!saved)return;
  if(useQuoteStore.getState().undoPricingReviewCosts(quote.id,saved.after,saved.entry)){
   setSaved(null);setMessage('Production assumptions undone.');
  }
 };
 return {shop,setShop,install,setInstall,preview,setPreview,plan,valid,estimating,editable,saved,message,setMessage,topEntry,save,undo,
  estimatedQuote:estimating&&plan?plan.quote:quote,quote};
}
export function QuoteProductionBaselineControl({baseline}:{baseline:ReturnType<typeof useQuoteProductionBaseline>}){
 const {shop,setShop,install,setInstall,preview,setPreview,plan,valid,editable,saved,message,setMessage,topEntry,save,undo,quote}=baseline;
 return <>
  {(plan?.areaCount||preview||message)&&<div className="qsr-baseline" aria-label="Baseline production costs" role="group">
   <div className="qsr-baseline-head"><div><strong>Production cost baseline</strong>
     <small>{preview?'Temporary estimate until you save the inputs.':'Fill missing shop and install costs with one set of rates.'}</small></div>
    <button type="button" aria-pressed={preview} onClick={()=>{setPreview(x=>!x);setMessage('');}}>
     {preview?'Show entered costs only':'Preview baseline'}
    </button>
   </div>
   {preview&&<><div className="qsr-inputs qsr-production-inputs">
    <label>Shop / fabrication $/SF<input type="number" min="0" max={MAX_PRODUCTION_RATE} step=".01"
     value={shop} onChange={e=>setShop(e.target.value)}/></label>
    <label>Installation $/SF<input type="number" min="0" max={MAX_PRODUCTION_RATE} step=".01"
     value={install} onChange={e=>setInstall(e.target.value)}/></label>
   </div>
   <div className="qsr-baseline-actions">
    <small>{!valid?'Enter valid rates for shop and installation.':plan?.areaCount?
     plan.areaCount+' '+(plan.areaCount===1?'area':'areas')+' previewed · '+plan.shopCount+' shop, '+plan.installCount+' install':
     'No measured areas need these production rates.'}</small>
    {editable&&<button type="button" onClick={save} disabled={!plan?.areaCount}>Save missing costs</button>}
   </div>
   <p className="qsr-note">Existing rates and overrides stay in place. Missing material, sink or other costs still need attention. Saving does not change selling prices.</p></>}
   {message&&<div className="qsr-baseline-actions"><span role="status">{message}</span>
    {editable&&saved?.after===quote&&topEntry===saved.entry&&
     <button type="button" onClick={undo}>Undo production costs</button>}</div>}
  </div>}
 </>;
}
