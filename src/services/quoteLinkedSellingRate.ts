import {quoteLineTotal,quoteTotal,type Quote} from '../types/quote';
import {projectAreaCost} from './quoteAreaCost';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {reconcilePriceRounding} from './quotePriceRounding';
import {quickAreaSummary} from './quoteQuickAreaSummary';
import {quoteSharedSlabEstimates} from './quoteSharedSlabs';

/** Use saved production costs per measured SF, then price the existing billed SF. */
export function planAreaSellingRate(quote:Quote,areaId:string,margin:number|undefined){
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
 if(margin===undefined||!Number.isFinite(margin)||margin<0||margin>.95)
  return {reason:'Enter a target gross margin from 0% to 95%.'} as const;
 const rate=Math.round((cost.materialCost+cost.shopCost+cost.installCost)/cost.measuredSf/(1-margin)*10000)/10000;
 if(!Number.isFinite(rate))return {reason:'The saved costs and measured SF do not produce a finite rate.'} as const;
 const updated=rate===line.rate?line:{...line,rate,
  ...(line.materialReference?{materialReference:{...line.materialReference,pricingSource:'manual-line-rate' as const}}:{}),
  ...((line.rateReference?.snapshot||line.rateReference?.rateBookItemId)?{rateReference:{...line.rateReference,snapshot:undefined,rateBookItemId:undefined}}:{}),
 };
 const next=updated===line?quote:reconcilePriceRounding({...quote,lines:quote.lines.map(item=>item.id===line.id?updated:item)});
 return {rate,billedSf,currentRate:line.rate,lineTotal:quoteLineTotal(updated),
  currentQuoteTotal:quoteTotal(quote),quoteTotal:quoteTotal(next),quote:next};
}
