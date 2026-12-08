import {isUnitBillingLine} from '../services/quoteUnitBilling';
import type {Quote,QuoteSection} from '../types/quote';
import {priceRoundingIncrements,priceRoundingLine,validPriceRounding} from '../services/quotePriceRounding';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {useQuoteStore} from '../store/quoteStore';
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
export function QuotePriceRoundingControl({quote,area}:{quote:Quote;area?:QuoteSection}){
 const setRounding=useQuoteStore(s=>s.setPriceRounding);
 const line=priceRoundingLine(quote,area?.id);
 const step=line?.rateReference?.priceRoundingIncrement;
 const unitBillingActive=quote.lines.some(isUnitBillingLine);
 const label=area?'Round up '+area.title+' price':'Round up project price';
 return <label className={'qq-price-rounding'+(step?' is-active':'')} title={unitBillingActive?'Remove the applied per-unit billing in Multifamily rollup first.':'Round the selling total up to the chosen dollar increment. Area rounding is applied before project rounding. Includes entered taxes and discounts; no change to rates or costs.'}>
  <small>{area?'Round up':'Project round up'}</small>
  <select aria-label={label} value={step??''} disabled={!quoteIsCommerciallyEditable(quote)||(unitBillingActive&&!step)} onChange={e=>{
   const value=Number(e.target.value);setRounding(quote.id,area?.id,validPriceRounding(value)?value:undefined);
  }}>
   <option value="">Off</option>
   {priceRoundingIncrements.map(n=><option key={n} value={n} disabled={unitBillingActive}>${n}</option>)}
  </select>
  {!!step&&<small className="qq-rounding-delta" aria-label={'Rounding adjustment for '+(area?.title??'project')}>+{money.format(line?.amount??0)}</small>}
 </label>;
}
