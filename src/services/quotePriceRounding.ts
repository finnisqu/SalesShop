import {quoteLineTotal,roundCurrency,type Quote,type QuoteLine} from '../types/quote';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';

export const priceRoundingIncrements=[1,5,10,25,50,100,500] as const;
export type PriceRoundingIncrement=typeof priceRoundingIncrements[number];
export function validPriceRounding(value:unknown):value is PriceRoundingIncrement{
 return priceRoundingIncrements.some(n=>n===value);
}
export function isPriceRoundingLine(line:QuoteLine):boolean{
 return validPriceRounding(line.rateReference?.priceRoundingIncrement);
}
export function priceRoundingLine(quote:Quote,sectionId?:string){
 return quote.lines.find(line=>line.sectionId===sectionId&&isPriceRoundingLine(line));
}
/** Work in cents; never round a negative credit or create a charge from zero. */
export function priceRoundUpAdjustment(subtotal:number,increment:PriceRoundingIncrement){
 const cents=Math.round(roundCurrency(subtotal)*100);
 if(cents<=0)return 0;
 const step=increment*100;
 return (Math.ceil(cents/step)*step-cents)/100;
}
/** A normal persisted selling adjustment: every existing total, contract,
 * revision and reporting path reads the same actual amounts. No SF/rate or
 * production cost is rewritten. Area rounding precedes project rounding. */
export function reconcilePriceRounding(quote:Quote):Quote{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule'||!quote.lines.some(isPriceRoundingLine))return quote;
 const baseByArea=new Map<string,number>();
 let base=0;
 for(const line of quote.lines){
  if(isPriceRoundingLine(line))continue;
  const value=quoteLineTotal(line);
  base+=value;
  if(line.sectionId)baseByArea.set(line.sectionId,(baseByArea.get(line.sectionId)??0)+value);
 }
 const areas=new Set(quote.sections.map(s=>s.id));
 const used=new Set<string|undefined>();
 const adjustments=new Map<string,number>();
 for(const line of quote.lines){
  if(!isPriceRoundingLine(line)||!line.sectionId||!areas.has(line.sectionId)||used.has(line.sectionId))continue;
  used.add(line.sectionId);
  const amount=priceRoundUpAdjustment(baseByArea.get(line.sectionId)??0,line.rateReference!.priceRoundingIncrement as PriceRoundingIncrement);
  adjustments.set(line.id,amount);base+=amount;
 }
 const project=priceRoundingLine(quote);
 if(project)adjustments.set(project.id,priceRoundUpAdjustment(base,project.rateReference!.priceRoundingIncrement as PriceRoundingIncrement));
 let changed=false;
 const lines=quote.lines.map(line=>{
  if(!isPriceRoundingLine(line))return line;
  const amount=adjustments.get(line.id)??0,active=adjustments.has(line.id);
  // Explicit zero cost: rounding is selling revenue, not a purchased item.
  const visible=active&&amount>0;
  if(line.amount===amount&&line.includeInTotal===visible&&line.customerVisible===visible&&line.internalCost===0&&line.kind==='item'&&line.pricingMode==='direct')return line;
  changed=true;
  return {...line,amount,kind:'item' as const,pricingMode:'direct' as const,internalCost:0,includeInTotal:visible,customerVisible:visible};
 });
 return changed?{...quote,lines}:quote;
}
export function withPriceRounding(quote:Quote,sectionId:string|undefined,increment:PriceRoundingIncrement|undefined,newId:string):Quote{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule'||(sectionId&&!quote.sections.some(s=>s.id===sectionId)))return quote;
 if(increment!==undefined&&!validPriceRounding(increment))return quote;
 const existing=priceRoundingLine(quote,sectionId);
 if(existing?.rateReference?.priceRoundingIncrement===increment)return quote;
 const lines=quote.lines.filter(line=>!(line.sectionId===sectionId&&isPriceRoundingLine(line)));
 if(increment!==undefined)lines.push({
  id:existing?.id??newId,sectionId,kind:'item',description:'Price rounding',pricingMode:'direct',
  amount:0,internalCost:0,customerVisible:false,includeInTotal:true,rateReference:{priceRoundingIncrement:increment},
 });
 return reconcilePriceRounding({...quote,lines});
}
export function reconcileQuotePriceRounding(quotes:Quote[]):Quote[]{
 const next=quotes.map(reconcilePriceRounding);
 return next.some((q,i)=>q!==quotes[i])?next:quotes;
}
