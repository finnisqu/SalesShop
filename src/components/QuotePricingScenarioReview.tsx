import {useState} from 'react';
import type {Quote} from '../types/quote';
import {quotePricingScenarios} from '../services/quotePricingScenarios';
import {BASELINE_PRODUCTION_RATES,MAX_PRODUCTION_RATE,planQuoteProductionBaseline,validBaselineRate} from '../services/quoteProductionBaseline';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {useQuoteStore} from '../store/quoteStore';
import './quote-pricing-scenarios.css';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
function optionalNumber(value:string){if(!value.trim())return undefined;const n=Number(value);return Number.isFinite(n)&&n>=0?n:undefined;}
export function QuotePricingScenarioReview({quote}:{quote:Quote}){
 return <PricingScenarioReview key={quote.id} quote={quote}/>;
}
function PricingScenarioReview({quote}:{quote:Quote}){
 const [margin,setMargin]=useState('30');
 const [multiplier,setMultiplier]=useState('2.2');
 const [sfRate,setSfRate]=useState('');
 const [units,setUnits]=useState('');
 const [shop,setShop]=useState(String(BASELINE_PRODUCTION_RATES.shop.toFixed(2)));
 const [install,setInstall]=useState(String(BASELINE_PRODUCTION_RATES.install.toFixed(2)));
 const [preview,setPreview]=useState(false);
 const [saved,setSaved]=useState<{after:Quote;entry:Quote}|null>(null);
 const [message,setMessage]=useState('');
 const topEntry=useQuoteStore(s=>s.undoStacks[quote.id]?.at(-1));
 const target=optionalNumber(margin),multiple=optionalNumber(multiplier);
 const rates={shop:optionalNumber(shop)??NaN,install:optionalNumber(install)??NaN};
 const valid=validBaselineRate(rates.shop)&&validBaselineRate(rates.install);
 const plan=valid?planQuoteProductionBaseline(quote,rates):null;
 const estimating=Boolean(preview&&plan?.areaCount);
 const editable=quoteIsCommerciallyEditable(quote)&&quote.documentType!=='pricing-schedule';
 const comparison=quotePricingScenarios(estimating&&plan?plan.quote:quote,(target??30)/100,multiple??2.2,
  optionalNumber(sfRate),optionalNumber(units));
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
 return <section className="qsr-panel" aria-label="Private quote-wide pricing review">
  <header><div><strong>Quote-wide cost & pricing comparison</strong>
   <small>PRIVATE · scenarios do not overwrite the quote</small></div>
   <strong>{comparison.complete?(estimating?'Estimated with baseline':'Costed'):'Cost estimate incomplete'}</strong></header>
  <div className="qsr-summary">
   <span><small>Areas</small><strong>{comparison.areaCount}</strong></span>
   <span><small>Billable SF</small><strong>{comparison.totalSf.toFixed(2)}</strong></span>
   <span><small>{estimating?'Costs incl. baseline':'Known costs'}</small><strong>{money.format(comparison.knownCosts)}</strong></span>
  </div>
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
  <div className="qsr-inputs">
   <label>Target margin %<input aria-label="Scenario target gross margin percent" type="number"
    min="0" max="95" step=".5" value={margin} onChange={e=>setMargin(e.target.value)}/></label>
   <label>Slab multiplier<input aria-label="Scenario slab multiplier" type="number"
    min=".1" max="50" step=".1" value={multiplier} onChange={e=>setMultiplier(e.target.value)}/></label>
   <label>Comparison $/SF<input aria-label="Scenario override selling per square foot"
    type="number" min="0" step=".01" placeholder="Area rates" value={sfRate}
    onChange={e=>setSfRate(e.target.value)}/></label>
   <label>Project units<input aria-label="Project unit count for pricing comparison"
    type="number" min="1" step="1" placeholder="Optional" value={units}
    onChange={e=>setUnits(e.target.value)}/></label>
  </div>
  <div className="qsr-table-scroll"><table>
   <thead><tr><th scope="col">Scenario</th><th scope="col">Price</th>
    <th scope="col">Gross profit</th><th scope="col">Margin</th>
    <th scope="col">$/SF</th><th scope="col">$/unit</th></tr></thead>
   <tbody>{[comparison.current,comparison.target,comparison.bySf,comparison.bySlab].map(row=>
    <tr key={row.label} title={row.reason??''}><th scope="row">{row.label}</th>
     <td>{row.price===undefined?'—':money.format(row.price)}</td>
     <td>{row.profit===undefined?'—':money.format(row.profit)}</td>
     <td>{row.margin===undefined?'—':row.margin.toFixed(1)+'%'}</td>
     <td>{row.perSf===undefined?'—':money.format(row.perSf)}</td>
     <td>{row.perUnit===undefined?'—':money.format(row.perUnit)}</td>
    </tr>)}</tbody>
  </table></div>
  {!comparison.complete&&<p className="qsr-warning">Missing buying costs are not treated as $0:
    {' '+comparison.missing.slice(0,5).join(' · ')}
    {comparison.missing.length>5?' (and more)':''}</p>}
  <p className="qsr-note">Changing these comparison inputs does not change saved quote prices.
   Area pricing methods, target margin and multiplier can be edited in the table or Calculator.
   Unmeasured charges, sinks, and General items retain their recorded selling prices.</p>
 </section>;
}
