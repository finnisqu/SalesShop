import type {QuoteLineMaterialReference} from '../types/quote';

/** Preserve the captured supplier price and effective date; capturing/importing a
 * price today does not mean the supplier's price is current today. */
export function materialBuyingEvidence(reference?:QuoteLineMaterialReference, today=new Date()){
 const valid=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
 const costPerSf=valid(reference?.sourceCostPerSf)?reference.sourceCostPerSf:
  valid(reference?.snapshot?.costPerSf)?reference.snapshot.costPerSf:undefined;
 return {costPerSf,...supplierPriceDateEvidence(reference?.snapshot?.sourceEffectiveDate,today)};
}

export function supplierPriceDateEvidence(raw:string|undefined,today=new Date()){
 const date=raw&&/^\d{4}-\d{2}-\d{2}$/.test(raw)?new Date(raw+'T00:00:00Z'):undefined;
 const effectiveDate=date&&Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===raw?raw:undefined;
 // Date-based rather than capture-date based. Twelve months is an advisory
 // review threshold, not a requirement or automatic price update.
 const cutoff=new Date(today.getTime());cutoff.setUTCFullYear(cutoff.getUTCFullYear()-1);
 const stale=Boolean(effectiveDate&&date&&date<=cutoff);
 return {effectiveDate,stale};
}
