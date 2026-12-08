import {quoteLineTotal,roundCurrency,type MultifamilyBillingSettings,type Quote,type QuoteLine} from '../types/quote';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {multifamilyRollup} from './quoteMultifamilyRollup';
import {reconcilePriceRounding} from './quotePriceRounding';
import {takeoffLayoutBlocks} from './quoteTakeoffHierarchy';

export function isMultifamilyBillingLine(line:QuoteLine){
 return line.rateReference?.estimate?.multifamilyBilling!==undefined;
}
export function savedMultifamilyBilling(quote:Quote){
 return quote.lines.find(isMultifamilyBillingLine)?.rateReference?.estimate?.multifamilyBilling;
}
export function withoutMultifamilyBilling(quote:Quote){
 return quote.lines.some(isMultifamilyBillingLine)?{...quote,lines:quote.lines.filter(line=>!isMultifamilyBillingLine(line))}:quote;
}

function billingInputs(quote:Quote,settings:MultifamilyBillingSettings){
 const base=withoutMultifamilyBilling(quote);
 const overview=multifamilyRollup(base,settings);
 if(!overview.layouts.length)return {error:'Add layout work before applying per-unit billing.'} as const;
 if(overview.layouts.some(layout=>!layout.valid||layout.ambiguous||layout.placedUnits!==layout.units))
  return {error:'Assign every layout unit to a building and floor, and resolve ambiguous takeoff counts.'} as const;
 const layouts=takeoffLayoutBlocks(base.sections).flatMap(block=>block.layout?[block.layout]:[]);
 // Only scalar values enter the key so round trips through JSONB cannot invalidate it.
 return {base,adjustments:overview.layouts.map((layout,index)=>({
  layoutId:layout.id,
  basisKey:JSON.stringify([layout.units,layout.repeatSelling,layout.sellingPerUnit,layout.measuredSfPerUnit,
   layouts[index].occurrences?.map(row=>[row.building,row.floor,row.units])]),
  delta:roundCurrency(layout.unitRoundedSelling-layout.fixedSelling-layout.repeatSelling),
 }))};
}

export function planMultifamilyBilling(quote:Quote,settings:MultifamilyBillingSettings|null,makeId:(id:string)=>string):{quote:Quote;error?:never}|{quote?:never;error:string}{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')
  return {error:'Open an editable quote to change billing.'} as const;
 if(!settings)return {quote:reconcilePriceRounding(withoutMultifamilyBilling(quote))};
 const inputs=billingInputs(quote,settings);
 if(!inputs.base)return {error:inputs.error};
 const prior=new Map(quote.lines.filter(isMultifamilyBillingLine).map(line=>[
  line.rateReference!.estimate!.multifamilyBilling!.layoutId,line.id,
 ]));
 const lines:QuoteLine[]=inputs.adjustments.map(({layoutId,delta,basisKey})=>({
  id:prior.get(layoutId)??makeId(layoutId),
  kind:delta<0?'discount':'item',description:'Per-unit billing adjustment',
  pricingMode:delta===0?'none':'direct',amount:Math.abs(delta),internalCost:0,
  customerVisible:delta!==0,includeInTotal:delta!==0,
  rateReference:{estimate:{multifamilyBilling:{...settings,layoutId,basisKey}}},
 }));
 return {quote:reconcilePriceRounding({...inputs.base,lines:[...inputs.base.lines,...lines]})};
}

/** An issued quote retains exactly the saved lines; only drafts may reapply. */
export function multifamilyBillingNeedsRefresh(quote:Quote){
 const settings=savedMultifamilyBilling(quote);
 if(!settings)return false;
 const inputs=billingInputs(quote,settings);
 if(!inputs.base)return true;
 const saved=quote.lines.filter(isMultifamilyBillingLine);
 if(saved.length!==inputs.adjustments.length)return true;
 const byId=new Map(saved.map(line=>[line.rateReference!.estimate!.multifamilyBilling!.layoutId,line]));
 return inputs.adjustments.some(({layoutId,delta,basisKey})=>{
  const line=byId.get(layoutId),metadata=line?.rateReference?.estimate?.multifamilyBilling;
  return !line||!!line.sectionId||metadata?.basisKey!==basisKey||metadata.roundUnitSf!==settings.roundUnitSf||
   metadata.roundUnitDollars!==settings.roundUnitDollars||quoteLineTotal(line)!==delta;
 });
}
