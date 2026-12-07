import {useState} from 'react';
import type {Quote} from '../types/quote';
import {quotePricingScenarios} from '../services/quotePricingScenarios';
import {QuoteProductionBaselineControl,useQuoteProductionBaseline} from './QuoteProductionBaselineControl';
import './quote-pricing-scenarios.css';
import {QuoteProfitabilityPanel,parseTargetMargin,type ProfitabilityNavigation} from './QuoteProfitabilityPanel';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
function optionalNumber(value:string){if(!value.trim())return undefined;const n=Number(value);return Number.isFinite(n)&&n>=0?n:undefined;}
export function QuotePricingScenarioReview({quote,onArea}:{quote:Quote;onArea?:ProfitabilityNavigation}){
 return <PricingScenarioReview key={quote.id} quote={quote} onArea={onArea}/>;
}
function PricingScenarioReview({quote,onArea}:{quote:Quote;onArea?:ProfitabilityNavigation}){
 const [margin,setMargin]=useState('30');
 const [multiplier,setMultiplier]=useState('2.2');
 const [sfRate,setSfRate]=useState('');
 const [units,setUnits]=useState('');
 const baseline=useQuoteProductionBaseline(quote);
 const target=parseTargetMargin(margin),multiple=optionalNumber(multiplier);
 const comparison=quotePricingScenarios(baseline.estimatedQuote,target??null,multiple??2.2,
  optionalNumber(sfRate),optionalNumber(units));
 return <section className="qsr-panel" aria-label="Private quote-wide pricing review">
  <header><div><strong>Quote-wide cost & pricing comparison</strong>
   <small>PRIVATE · scenarios do not overwrite the quote</small></div>
   <strong>{comparison.complete?(baseline.estimating?'Estimated with baseline':'Costed'):'Cost estimate incomplete'}</strong></header>
  <QuoteProfitabilityPanel estimate={comparison.estimate} margin={margin} setMargin={setMargin} preview={baseline.estimating} onArea={onArea} targetLabel="Scenario target gross margin percent"/>
  <p className="qsr-note">{comparison.areaCount} Areas · {comparison.totalSf.toFixed(2)} billable SF</p>
  <QuoteProductionBaselineControl baseline={baseline}/>
  <div className="qsr-inputs">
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
   <thead><tr><th scope="col">Scenario</th><th scope="col">Price incl. tax</th>
    <th scope="col">Gross profit</th><th scope="col">Margin</th>
    <th scope="col">$/SF (net)</th><th scope="col">$/unit (net)</th></tr></thead>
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
   Square-foot and slab scenarios retain other charges and recorded taxes, but do not recalculate tax or price rounding. Profit, margin and unit comparisons exclude tax.</p>
 </section>;
}
