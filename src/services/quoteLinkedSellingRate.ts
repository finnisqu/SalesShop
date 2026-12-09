import {quoteLineTotal,quoteTotal,type Quote,type QuoteLine} from '../types/quote';
import {projectAreaCost} from './quoteAreaCost';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {reconcilePriceRounding} from './quotePriceRounding';
import {quickAreaSummary} from './quoteQuickAreaSummary';
import {quoteSharedSlabEstimates} from './quoteSharedSlabs';

export const sellingRateCategories=['material','shop','install'] as const;
export type SellingRateCategory=(typeof sellingRateCategories)[number];
export type SellingRateMargins={
 defaultMargin:number|undefined;
 categories?:Partial<Record<SellingRateCategory,number>>;
};
const validMargin=(margin:number|undefined):margin is number=>
 margin!==undefined&&Number.isFinite(margin)&&margin>=0&&margin<=.95;

function deriveAreaSellingRate(quote:Quote,areaId:string,settings:SellingRateMargins,useSavedAreaMargin:boolean){
 const area=quote.sections.find(section=>section.id===areaId);
 if(!area||isGeneralTakeoffSection(area)||quote.documentType==='pricing-schedule'||!quoteIsCommerciallyEditable(quote))
  return {reason:'Open an editable quote Area to apply a rate.'} as const;
 const summary=quickAreaSummary(quote,area),line=summary.primary;
 const billedSf=line?.quantity??0;
 const source=line?.quantitySource;
 const hasSfBasis=source?source.sectionId===areaId&&source.field==='countertopSf':
  line?.unitLabel?.trim().toUpperCase()==='SF'||
  (!line?.unitLabel&&line?.kind==='material'&&Math.abs(billedSf-summary.billedSf)<.0001);
 if(!line?.includeInTotal||(line.kind!=='material'&&line.kind!=='item')||line.internalOnlyCost||line.pricingMode!=='quantity-rate'||
    !hasSfBasis||!Number.isFinite(billedSf)||billedSf<=0)
  return {reason:'Set the Area countertop line to square-foot pricing first.'} as const;
 if(quoteSharedSlabEstimates(quote).some(pool=>!pool.valid&&pool.pool.sectionIds.includes(areaId)))
  return {reason:'Resolve the Area’s shared slab pool before deriving a rate.'} as const;
 const cost=projectAreaCost(quote,area);
 if(cost.measuredSf<=0||cost.materialCost===undefined||cost.shopCost===undefined||cost.installCost===undefined)
  return {reason:'Save the Area’s measured SF, material, shop and installation costs first.'} as const;
 const margin=useSavedAreaMargin?area.scope?.targetMargin??settings.defaultMargin:settings.defaultMargin;
 const {categories}=settings;
 if(!validMargin(settings.defaultMargin)||!validMargin(margin)||
   sellingRateCategories.some(category=>categories?.[category]!==undefined&&!validMargin(categories[category])))
  return {reason:'Enter margins from 0% to 95%.'} as const;
 const categoryCosts={material:cost.materialCost,shop:cost.shopCost,install:cost.installCost};
 const targetSell=sellingRateCategories.reduce((total,category)=>
  total+categoryCosts[category]/(1-(categories?.[category]??margin)),0);
 const rate=Math.round(targetSell/cost.measuredSf*10000)/10000;
 if(!Number.isFinite(rate)||!Number.isFinite(rate*billedSf))
  return {reason:'The saved costs and measured SF do not produce a finite price.'} as const;
 const updated=rate===line.rate?line:{...line,rate,
  ...(line.materialReference?{materialReference:{...line.materialReference,pricingSource:'manual-line-rate' as const}}:{}),
  ...((line.rateReference?.snapshot||line.rateReference?.rateBookItemId)?{rateReference:{...line.rateReference,snapshot:undefined,rateBookItemId:undefined}}:{}),
 };
 return {rate,billedSf,currentRate:line.rate,lineTotal:quoteLineTotal(updated),line,updated,margin};
}

function quoteWithRates(quote:Quote,replacements:ReadonlyMap<string,QuoteLine>):Quote{
 if(!replacements.size)return quote;
 return reconcilePriceRounding({...quote,lines:quote.lines.map(line=>replacements.get(line.id)??line)});
}

/** Standalone Area override; the explicitly entered margin wins. */
export function planAreaSellingRate(quote:Quote,areaId:string,margin:number|undefined){
 const area=deriveAreaSellingRate(quote,areaId,{defaultMargin:margin},false);
 if(!area.updated)return {...area,quote:undefined,currentQuoteTotal:undefined,quoteTotal:undefined};
 const next=quoteWithRates(quote,new Map(area.line===area.updated?[]:[[area.line.id,area.updated]]));
 return {...area,currentQuoteTotal:quoteTotal(quote),quoteTotal:quoteTotal(next),quote:next};
}

/** All selected rates come from the same saved costs and share one rounding pass. */
export function planQuoteSellingRates(quote:Quote,areaIds:readonly string[],settings:SellingRateMargins){
 const areas=quote.sections.filter(area=>!isGeneralTakeoffSection(area)).map(area=>({
  areaId:area.id,label:area.title, ...deriveAreaSellingRate(quote,area.id,settings,true),
 }));
 const selected=new Set(areaIds);
 const rows=areas.filter(area=>selected.has(area.areaId));
 const replacements=new Map<string,QuoteLine>();
 for(const area of rows){
  if(area.updated&&area.updated!==area.line)replacements.set(area.updated.id,area.updated);
 }
 const committable=selected.size===areaIds.length&&rows.length===selected.size&&rows.every(area=>area.updated);
 const next=committable?quoteWithRates(quote,replacements):quote;
 return {areas,quote:next,currentQuoteTotal:quoteTotal(quote),quoteTotal:quoteTotal(next),
  changedCount:next===quote?0:replacements.size};
}
