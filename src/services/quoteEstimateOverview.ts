import {quoteLineTotal,quoteTotal,roundCurrency,type Quote,type QuoteSection} from '../types/quote';
import {measuredAreaCostSf,projectAreaCost,type AreaCostProjection} from './quoteAreaCost';
import {materialBuyingEvidence} from './materialBuyingEvidence';
import {quickAreaSummary,quickGeneralSummary} from './quoteQuickAreaSummary';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {summarizeQuoteInternalPricing} from './quoteInternalPricing';
import {effectiveQuoteSlabEstimates} from './quoteSharedSlabs';
import type {QuoteColumnGroup,QuoteColumns} from './quoteColumnViews';

export type EstimateDestination='material'|'cost'|'price'|'sf'|'area'|'specialty';
export type EstimateFinding={id:string;areaId:string|null;label:string;detail:string;destination:EstimateDestination};
const cash=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const money=(n:number|undefined)=>n===undefined?'Not set':cash.format(n);
const numeric=(n:number|undefined,unit='')=>n===undefined?'—':number.format(n)+unit;
export type AreaColumnFact={label:string;value:string;destination:EstimateDestination;warning?:boolean};

export function areaEstimateFindings(quote:Quote,area:QuoteSection,today=new Date(),projection?:AreaCostProjection):EstimateFinding[]{
 const results:EstimateFinding[]=[];
 const add=(kind:string,label:string,detail:string,destination:EstimateDestination)=>
  results.push({id:area.id+':'+kind,areaId:area.id,label,detail,destination});
 const summary=quickAreaSummary(quote,area),scope=area.scope;
 if(scope?.takeoffPieces?.some(p=>!p.excludedFromQuote&&
  (!(Number(p.lengthIn)>0)||!(Number(p.widthIn)>0)||!(Number(p.count)>0))))
  add('dimensions','Check piece dimensions','An included piece has missing or zero dimensions or count.','sf');
 if(measuredAreaCostSf(area)<=0)return results;
 const cost=projection??projectAreaCost(quote,area);
 const reference=scope?.takeoffMaterialReference??summary.primary?.materialReference;
 const evidence=materialBuyingEvidence(reference,today);
 if(!scope?.takeoffMaterial?.trim()&&!reference?.snapshot?.materialName)
  add('material','Material not selected','Assign a stone or confirm a budgetary allowance.','material');
 else if(evidence.stale)
  add('date','Older supplier price','Supplier price effective '+evidence.effectiveDate+'; confirm before accepting the estimate.','material');
 else if(!evidence.effectiveDate)
  add('date','Undated supplier price','The material selection has no confirmed effective pricing date.','material');
 if(!cost.complete)add('cost','Incomplete estimate',cost.missingCostItems.join(', ')+'.','cost');
 const target=scope?.targetMargin;
 if(cost.marginPercent!==undefined&&typeof target==='number'&&Number.isFinite(target)&&target>=0&&target<1){
  // Tax is not revenue. Compare on the same net selling basis as the quote summary.
  const tax=quote.lines.filter(l=>l.sectionId===area.id&&l.kind==='tax').reduce((n,l)=>n+quoteLineTotal(l),0);
  const sales=roundCurrency(cost.priceTotal-tax);
  if(sales>0&&(sales-cost.totalKnownCost)/sales<target)
   add('margin','Below target margin','Estimated margin is below the selected '+number.format(target*100)+'% target.','price');
 }
 return results;
}

/** Private, read-only estimates. Use the existing physical cost projection for
 * measured areas (including shared slab allocations), not line-level material
 * estimates a second time. Unmeasured/General charges use their line costs. */
export function quoteEstimateOverview(quote:Quote,today=new Date()){
 let knownCost=0,material=0,production=0,remaining=0,measured=0,covered=0;
 const findings:EstimateFinding[]=[];
 let missing=0,tracked=false;
 const general=quickGeneralSummary(quote);
 const measuredGeneralIds=new Set<string>();
 const invalidPoolIds=new Set(effectiveQuoteSlabEstimates(quote).filter(p=>!p.valid).flatMap(p=>p.pool.sectionIds));
 for(const area of quote.sections.filter(s=>!isGeneralTakeoffSection(s)||measuredAreaCostSf(s)>0)){
  const sf=measuredAreaCostSf(area);
  if(sf>0){
   const cost=projectAreaCost(quote,area);
   const invalidPool=invalidPoolIds.has(area.id);
   const generalArea=isGeneralTakeoffSection(area);
   if(generalArea)measuredGeneralIds.add(area.id);
   const areaFindings=areaEstimateFindings(quote,area,today,cost);
   tracked=true;measured++;
   if(cost.complete&&!invalidPool&&!areaFindings.some(f=>f.id.endsWith(':dimensions')))covered++;else missing++;
   if(invalidPool)findings.push({id:area.id+':pool',areaId:area.id,label:'Review shared slab pool',
    detail:'The saved slab purchasing group no longer matches these areas. The known cost uses a provisional estimate.',destination:'material'});
   knownCost+=cost.totalKnownCost;
   material+=cost.materialCost??0;
   production+=(cost.shopCost??0)+(cost.installCost??0);
   remaining+=cost.totalKnownCost-(cost.materialCost??0)-(cost.shopCost??0)-(cost.installCost??0);
   findings.push(...areaFindings.map(f=>generalArea&&f.destination==='cost'?{...f,destination:'area' as const}:f));
  }else{
   const lines=quote.lines.filter(l=>l.sectionId===area.id);
   const summary=summarizeQuoteInternalPricing(lines);
   const entered=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:0;
   const extra=entered(area.scope?.shopCostOverride)+entered(area.scope?.installCostOverride);
   tracked ||= summary.costRequiredLineCount>0||summary.knownInternalCost!==0||extra!==0;
   knownCost+=summary.knownInternalCost+extra;production+=extra;remaining+=summary.knownInternalCost;
   const missingLines=summary.costRequiredLineCount-summary.costedLineCount;
   if(missingLines>0){missing++;findings.push({id:area.id+':lines',areaId:area.id,label:'Incomplete line costs',
    detail:missingLines+' priced line(s) need a private cost.',destination:'cost'});}
   const dimensionFindings=areaEstimateFindings(quote,area,today);
   if(dimensionFindings.length){missing++;findings.push(...dimensionFindings);}
  }
 }
 const generalCost=summarizeQuoteInternalPricing(general.lines.filter(l=>!l.sectionId||!measuredGeneralIds.has(l.sectionId)));
 tracked ||= generalCost.costRequiredLineCount>0||generalCost.knownInternalCost!==0;
 knownCost+=generalCost.knownInternalCost;remaining+=generalCost.knownInternalCost;
 const missingGeneral=generalCost.costRequiredLineCount-generalCost.costedLineCount;
 if(missingGeneral>0){missing++;findings.push({id:'general:cost',areaId:null,label:'Incomplete General costs',
  detail:missingGeneral+' General charge(s) need a private cost.',destination:'cost'});}
 const total=quoteTotal(quote),tax=roundCurrency(quote.lines.filter(l=>l.kind==='tax').reduce((n,l)=>n+quoteLineTotal(l),0));
 const sales=roundCurrency(total-tax);
 knownCost=roundCurrency(knownCost);
 const complete=tracked&&missing===0;
 const spread=complete?roundCurrency(sales-knownCost):undefined;
 return {total,tax,sales,knownCost,material:roundCurrency(material),production:roundCurrency(production),
  remaining:roundCurrency(remaining),measured,covered,complete,tracked,spread,
  marginPercent:spread!==undefined&&sales>0?Math.round(spread/sales*1000)/10:undefined,findings};
}

export const areaColumnHeaders:Record<QuoteColumnGroup,readonly string[]>={
 material:['Supplier','Buying $/SF','Slab unit cost','Price effective'],
 selling:['Sell basis','Sell / SF'],
 cost:['Material buying','Shop cost','Install cost','Known cost','Margin'],
 technical:['Pieces','Miter (IN)','Splash (LF)','Cutouts'],
 review:['Cost basis','Estimate status'],
};
export function areaColumnGroup(label:string):QuoteColumnGroup|undefined{
 return (Object.keys(areaColumnHeaders) as QuoteColumnGroup[]).find(group=>areaColumnHeaders[group].includes(label));
}
export function areaColumnFacts(quote:Quote,area:QuoteSection,columns:QuoteColumns,today=new Date()):AreaColumnFact[]{
 const data=quickAreaSummary(quote,area),scope=area.scope,reference=scope?.takeoffMaterialReference??data.primary?.materialReference;
 const snapshot=reference?.snapshot,evidence=materialBuyingEvidence(reference,today);
 const projection=columns.cost||columns.review||columns.material?projectAreaCost(quote,area):undefined;
 const facts:AreaColumnFact[]=[];
 const add=(label:string,value:string,destination:EstimateDestination,warning=false)=>facts.push({label,value,destination,warning});
 if(columns.material){
  add('Supplier',snapshot?.supplier??'Not set','material');
  add('Buying $/SF',money(evidence.costPerSf),'material',evidence.costPerSf===undefined);
  add('Slab unit cost',money(projection?.slabCost),'cost');
  add('Price effective',evidence.effectiveDate??'Undated','material',evidence.stale||!evidence.effectiveDate);
 }
 if(columns.selling){
  const primary=data.primary;
  add('Sell basis',!primary?'Not priced':primary.pricingMode==='quantity-rate'?'Quantity × rate':
   primary.pricingMode==='slab-multiplier'?'Slab multiplier':primary.pricingMode==='direct'?'Fixed price':'Notes only','price');
  add('Sell / SF',data.billedSf>0&&primary?.includeInTotal?money(data.materialPrice/data.billedSf):'—','price');
 }
 if(columns.cost&&projection){
  add('Material buying',money(projection.materialCost),'cost',projection.materialCost===undefined);
  add('Shop cost',money(projection.shopCost),'cost',projection.shopCost===undefined);
  add('Install cost',money(projection.installCost),'cost',projection.installCost===undefined);
  add('Known cost',money(projection.totalKnownCost)+(projection.complete?'':' · partial'),'cost',!projection.complete);
  const pretax=roundCurrency(projection.priceTotal-quote.lines.filter(l=>l.sectionId===area.id&&l.kind==='tax')
   .reduce((n,l)=>n+quoteLineTotal(l),0));
  add('Margin',!projection.complete||pretax<=0?'Incomplete':
   ((pretax-projection.totalKnownCost)/pretax*100).toFixed(1)+'%','cost',!projection.complete);
 }
 if(columns.technical){
  add('Pieces',numeric(scope?.takeoffPieces?.filter(p=>!p.excludedFromQuote).reduce((n,p)=>n+p.count,0)),'sf');
  add('Miter (IN)',numeric(scope?.miterInches,' in'),'sf');
  add('Splash (LF)',numeric(scope?.splashLf,' LF'),'sf');
  add('Cutouts',numeric(scope?.cutoutCount),'sf');
 }
 if(columns.review){
  const issues=areaEstimateFindings(quote,area,today,projection);
  const costBasis=projection?.costSource==='manual'?'Entered buying total':
   projection?.costSource==='slab'?'Slab buying estimate':
   projection?.costSource==='derived-sf'?'Derived SF cost':'Unknown buying cost';
  add('Cost basis',data.measuredSf>0?costBasis:'Line costs','cost',data.measuredSf>0&&projection?.costSource==='unknown');
  add('Estimate status',issues.length?issues.length+' to review':data.measuredSf>0?'Cost inputs covered':'No measured scope',
   issues[0]?.destination??'cost',issues.length>0);
 }
 return facts;
}
