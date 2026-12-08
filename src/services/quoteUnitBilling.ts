import {quoteLineTotal,quoteTotal,type Quote,type QuoteLine,type QuoteUnitBillingOptions,type QuoteUnitBillingSelection} from '../types/quote';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {multifamilyRollup} from './quoteMultifamilyRollup';
import {isPriceRoundingLine} from './quotePriceRounding';

const BILLING_DESCRIPTION='Per-unit billing adjustment';


/** Persist the explicit correction as a normal amount. Existing contract,
 * revisions and customer PDF read the same selling total; the calculation
 * settings are private JSON metadata, not contract copy. */
export function isUnitBillingLine(line:QuoteLine){
 return line.rateReference?.estimate?.unitBilling!==undefined;
}

export function quoteWithoutUnitBilling(quote:Quote):Quote{
 return quote.lines.some(isUnitBillingLine)
  ? {...quote,lines:quote.lines.filter(line=>!isUnitBillingLine(line))}
  : quote;
}

type BillingPlan={ok:true;total:number;amount:number;basisKey:string;options:QuoteUnitBillingOptions}|{ok:false;error:string};

export function planUnitBilling(quote:Quote,options:QuoteUnitBillingOptions):BillingPlan{
 if(quote.documentType!=='quote')return {ok:false,error:'Per-unit billing is available only for quotes.'};
 if(typeof options?.roundUnitSf!=='boolean'||typeof options?.roundUnitDollars!=='boolean'||
    (!options.roundUnitSf&&!options.roundUnitDollars)){
  return {ok:false,error:'Choose a per-unit rounding option first.'};
 }
 if(quote.lines.some(isPriceRoundingLine)){
  return {ok:false,error:'Remove project or Area price rounding before applying per-unit billing.'};
 }
 const base=quoteWithoutUnitBilling(quote);
 const preview=multifamilyRollup(base,options);
 if(!preview.layouts.length||preview.layouts.some(layout=>!layout.valid||layout.ambiguous)){
  return {ok:false,error:'Resolve incomplete or ambiguous layout quantities before applying.'};
 }
 const amounts=[preview.currentQuoteTotal,preview.unitRoundedQuoteTotal,preview.previewDifference];
 if(amounts.some(value=>!Number.isFinite(value))||preview.currentQuoteTotal<=0||preview.previewDifference<0){
  return {ok:false,error:'Review the quote total before applying per-unit billing.'};
 }
 // Compare exact priced layout facts, not timestamps, notes, or customer
 // information. Moving the same units between floors does not change billing.
 const basisKey=JSON.stringify([
  [...preview.layouts].sort((a,b)=>a.id.localeCompare(b.id)).map(layout=>[
   layout.id,layout.units,layout.unitRoundedSelling,layout.fixedSelling,
  ]),
  ...amounts,
 ]);
 return {ok:true,total:preview.unitRoundedQuoteTotal,amount:preview.previewDifference,basisKey,
  options:{roundUnitSf:options.roundUnitSf,roundUnitDollars:options.roundUnitDollars}};
}

export function unitBillingNeedsRefresh(quote:Quote){
 const lines=quote.lines.filter(isUnitBillingLine);
 if(!lines.length)return false;
 if(lines.length!==1)return true;
 const line=lines[0],value=line.rateReference?.estimate?.unitBilling;
 if(value?.version!==1||line.pricingMode!=='direct'||line.kind!=='item'||line.sectionId!==undefined||
    line.description!==BILLING_DESCRIPTION||line.internalCost!==0)return true;
 const plan=planUnitBilling(quote,value.options);
 return !plan.ok||plan.basisKey!==value.basisKey||quoteTotal(quote)!==plan.total||
  line.amount!==plan.amount||quoteLineTotal(line)!==plan.amount||
  line.includeInTotal!==(plan.amount>0)||line.customerVisible!==(plan.amount>0);
}

export function withUnitBilling(quote:Quote,options:QuoteUnitBillingOptions|undefined,newId:string){
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType!=='quote')return undefined;
 if(!options)return quoteWithoutUnitBilling(quote);
 const current=quote.lines.filter(isUnitBillingLine);
 if(current.length>1||(!current.length&&(!newId||quote.lines.some(line=>line.id===newId))))return undefined;
 const plan=planUnitBilling(quote,options);
 if(!plan.ok)return undefined;
 const selection:QuoteUnitBillingSelection={version:1,basisKey:plan.basisKey,options:plan.options};
 const visible=plan.amount>0;
 const line:QuoteLine={
  id:current[0]?.id??newId,kind:'item',description:BILLING_DESCRIPTION,pricingMode:'direct',
  amount:plan.amount,internalCost:0,includeInTotal:visible,customerVisible:visible,
  rateReference:{estimate:{unitBilling:selection}},
 };
 const base=quoteWithoutUnitBilling(quote);
 const next={...base,lines:[...base.lines,line]};
 return quoteTotal(next)===plan.total?next:undefined;
}
