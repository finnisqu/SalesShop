import {quoteLineTotal,roundCurrency,type Quote} from '../types/quote';
import {measuredAreaCostSf,projectAreaCost} from './quoteAreaCost';
import {quickAreaSummary,quickRoundedSf} from './quoteQuickAreaSummary';
import {effectiveQuoteSlabEstimates,allocatedSharedSlabCost} from './quoteSharedSlabs';
import {marginTarget,quoteEstimateOverview} from './quoteEstimateOverview';

type Scenario={label:string;price?:number;profit?:number;margin?:number;perSf?:number;perUnit?:number;reason?:string};
export function quotePricingScenarios(quote:Quote,margin:number|null=.30,multiplier=2.2,sfRate?:number,units?:number){
 const estimate=quoteEstimateOverview(quote);
 const areas=quote.sections.filter(section=>measuredAreaCostSf(section)>0).map(section=>{
  const sf=measuredAreaCostSf(section),summary=quickAreaSummary(quote,section);
  return {section,sf,sellSf:section.scope?.takeoffPieces?.length?summary.billedSf:quickRoundedSf(sf,section.scope?.billableSfRounding),
   primary:summary.primary?.includeInTotal?summary.primary:undefined,cost:projectAreaCost(quote,section)};
 });
 const knownCosts=estimate.knownCost,complete=estimate.complete;
 const missing=estimate.rows.flatMap(row=>row.missingCostItems.map(item=>row.label+': '+item));
 const totalSf=roundCurrency(areas.reduce((n,a)=>n+a.sellSf,0)),current=estimate.total;
 const make=(label:string,price?:number,reason?:string):Scenario=>{
  if(price===undefined||!Number.isFinite(price))return {label,reason:reason||'Missing estimates'};
  const p=roundCurrency(price),sales=roundCurrency(p-estimate.tax),profit=complete?roundCurrency(sales-knownCosts):undefined;
  return {label,price:p,profit,margin:profit!==undefined&&sales>0?Math.round(profit/sales*1000)/10:undefined,
   perSf:totalSf?roundCurrency(sales/totalSf):undefined,perUnit:units&&units>0?roundCurrency(sales/units):undefined};
 };
 const extra=current-areas.reduce((n,a)=>n+(a.primary?quoteLineTotal(a.primary):0),0);
 const validRate=(rate:number|undefined)=>rate!==undefined&&Number.isFinite(rate)&&rate>=0;
 const bySf=areas.length&&areas.every(a=>a.primary&&validRate(sfRate??a.primary.rate))
  ?make('Square-foot pricing',extra+areas.reduce((n,a)=>n+roundCurrency(a.sellSf*(sfRate??a.primary?.rate??0)),0))
  :make('Square-foot pricing',undefined,'Enter SF selling rates and measured surface lines for all measured Areas');
 const invalidPoolIds=new Set(effectiveQuoteSlabEstimates(quote).filter(p=>!p.valid).flatMap(p=>p.pool.sectionIds));
 const slabBuying=areas.map(a=>{
  if(invalidPoolIds.has(a.section.id)||!a.primary)return undefined;
  const award=a.section.scope?.sourcingAward;
  if(award)return award.purchaseUnits===undefined?undefined:award.material;
  const pool=allocatedSharedSlabCost(quote,a.section.id);
  return pool?pool.cost:a.cost.slabCost!==undefined&&a.cost.purchaseSlabs!==undefined?
   roundCurrency(a.cost.slabCost*a.cost.purchaseSlabs):undefined;
 });
 const slabReady=areas.length&&Number.isFinite(multiplier)&&multiplier>0&&slabBuying.every(n=>n!==undefined);
 const bySlab=slabReady?make('Slab multiplier',extra+slabBuying.reduce<number>((n,a)=>n+roundCurrency(multiplier*(a??0)),0))
  :make('Slab multiplier',undefined,'Enter slab purchase cost, size and count and review shared pools');
 const target=marginTarget(estimate,margin??undefined);
 return {knownCosts,complete,missing,totalSf,areaCount:estimate.rows.filter(r=>r.areaId!==null).length,estimate,
  current:make('Current quote',current),
  target:target?make('Target margin',target.sales+estimate.tax):
   make('Target margin',undefined,complete?'Enter a target from 0–95%':'Complete all private costs first'),
  bySf,bySlab};
}
