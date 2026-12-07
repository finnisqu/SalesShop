import type {QuoteLineMaterialReference} from '../types/quote';
import {materialBuyingEvidence} from '../services/materialBuyingEvidence';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});

/** Internal quote editor only; never render in customer paper or share routes. */
export function MaterialBuyingEvidence({reference,compact=false}:{
 reference?:QuoteLineMaterialReference;compact?:boolean;
}){
 const {costPerSf,effectiveDate,stale}=materialBuyingEvidence(reference);
 return <span className={'ss-material-buying-evidence'+(compact?' is-compact':'')+(stale||!effectiveDate?' needs-review':'')}
  title={stale?'Supplier price is at least 12 months old. Confirm with the distributor.':!effectiveDate?'Supplier price effective date is unknown. Confirm before accepting.':'Captured supplier buying cost, not selling price.'}>
  <span>{costPerSf===undefined?'Buying $/SF unknown':money.format(costPerSf)+'/SF buy'}</span>
  <span>{effectiveDate?' · '+effectiveDate:' · Price date unknown'}{stale?' · Verify':''}</span>
 </span>;
}
