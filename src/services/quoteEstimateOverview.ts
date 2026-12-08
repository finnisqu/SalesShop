import {sourcingNeedsRefresh} from './quoteSourcingState';
import {projectCostAllocations,projectCostLines} from './quoteProjectCostProjection';
import {quoteLineTotal,quoteTotal,roundCurrency,type Quote,type QuoteSection,type QuoteLine} from '../types/quote';
import {measuredAreaCostSf,projectAreaCost,type AreaCostProjection} from './quoteAreaCost';
import {materialBuyingEvidence,supplierPriceDateEvidence} from './materialBuyingEvidence';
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
 const measured=measuredAreaCostSf(area)>0;
 const reference=scope?.takeoffMaterialReference??summary.primary?.materialReference;
 const award=scope?.sourcingAward;
 const evidence=award?supplierPriceDateEvidence(award.priceDate,today):materialBuyingEvidence(reference,today);
 if(!measured&&!reference&&!scope?.takeoffMaterial?.trim())return results;
 if(!scope?.takeoffMaterial?.trim()&&!reference?.snapshot?.materialName)
  add('material','Material not selected','Assign a stone or confirm a budgetary allowance.','material');
 else if(evidence.stale)
  add('date','Older supplier price','Supplier price effective '+evidence.effectiveDate+'; confirm before accepting the estimate.','material');
 else if(!evidence.effectiveDate)
  add('date','Undated supplier price','The material selection has no confirmed effective pricing date.','material');
 if(!measured)return results;
 const cost=projection??projectAreaCost(quote,area);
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

export type ProfitabilityRow={
 areaId:string|null;label:string;sales:number;tax:number;knownCost:number;
 material:number;shop:number;install:number;sink:number;other:number;
 measuredSf:number;tracked:boolean;complete:boolean;spread?:number;marginPercent?:number;
 targetMargin?:number;missingCostItems:string[];findings:EstimateFinding[];
};

/** Round upward to a cent so the suggested before-tax price actually meets
 * the target. Never recommend a target from incomplete costs or a blank/invalid input. */
export function marginTarget(estimate:Pick<ProfitabilityRow,'knownCost'|'sales'|'complete'>,target:number|undefined){
 if(!estimate.complete||!Number.isFinite(estimate.knownCost)||estimate.knownCost<0||
  target===undefined||!Number.isFinite(target)||target<0||target>.95)return undefined;
 const sales=Math.ceil(estimate.knownCost/(1-target)*100-1e-8)/100;
 return Number.isFinite(sales)?{sales,difference:roundCurrency(sales-estimate.sales)}:undefined;
}
function lineBreakdown(lines:QuoteLine[]){
 const summary=summarizeQuoteInternalPricing(lines);
 let material=0,sink=0;
 const byId=new Map(lines.map(line=>[line.id,line]));
 for(const line of summary.lines){
  const source=byId.get(line.lineId);
  if(source?.kind==='material')material+=line.internalCost??0;
  else if(source?.kind==='sink'||source?.takeoffSinkId)sink+=line.internalCost??0;
 }
 return {summary,material:roundCurrency(material),sink:roundCurrency(sink),
  other:roundCurrency(summary.knownInternalCost-material-sink)};
}
function finishRow(row:Omit<ProfitabilityRow,'spread'|'marginPercent'>):ProfitabilityRow{
 const spread=row.complete?roundCurrency(row.sales-row.knownCost):undefined;
 return {...row,spread,marginPercent:spread!==undefined&&row.sales>0?
  Math.round(spread/row.sales*1000)/10:undefined};
}
const entered=(n:number|undefined)=>typeof n==='number'&&Number.isFinite(n)&&n>=0?n:0;
const taxFor=(lines:QuoteLine[])=>roundCurrency(lines.filter(l=>l.kind==='tax').reduce((n,l)=>n+quoteLineTotal(l),0));

/** Same private estimate for each Area, columns, and the project totals.
 * Measured space uses the physical purchasing model; line-only work uses
 * its recorded costs. Invalid dimensions or slab pools prevent certification. */
export function areaProfitability(quote:Quote,area:QuoteSection,today=new Date(),
 invalidPoolIds=new Set(effectiveQuoteSlabEstimates(quote).filter(p=>!p.valid).flatMap(p=>p.pool.sectionIds)),
 allocations=projectCostAllocations(quote)):ProfitabilityRow{
 const lines=quote.lines.filter(l=>l.sectionId===area.id);
 const tax=taxFor(lines),sales=roundCurrency(lines.reduce((n,l)=>n+quoteLineTotal(l),0)-tax);
 const sf=measuredAreaCostSf(area);
 const common={areaId:area.id,label:area.title||'Unnamed Area',sales,tax,measuredSf:sf,targetMargin:area.scope?.targetMargin};
 const invalidPool=invalidPoolIds.has(area.id);
 const share=allocations.allocatedByArea.get(area.id)??0;
 const missingShare=allocations.missingAreas.has(area.id);
 if(sf>0){
  const cost=projectAreaCost(quote,area);
  const findings=areaEstimateFindings(quote,area,today,cost);
  if(invalidPool)findings.push({id:area.id+':pool',areaId:area.id,label:'Review shared slab pool',
   detail:'The saved slab purchasing group no longer matches these areas. The known cost uses a provisional estimate.',destination:'material'});
  const missingCostItems=[...cost.missingCostItems];
  if(invalidPool)missingCostItems.push('Shared slab pool');
  if(missingShare)missingCostItems.push('Allocated project costs');
  if(findings.some(f=>f.id.endsWith(':dimensions')))missingCostItems.push('Piece dimensions');
  const material=cost.materialCost??0,shop=cost.shopCost??0,install=cost.installCost??0;
  // Includes independent, non-takeoff sink lines as well as priced takeoff sinks.
  const sink=roundCurrency((cost.sinkCost??0)+lineBreakdown(lines.filter(l=>l.kind==='sink'&&!l.takeoffSinkId)).sink);
  return finishRow({...common,tracked:true,complete:missingCostItems.length===0,
   knownCost:roundCurrency(cost.totalKnownCost+share),material,shop,install,sink,
   other:roundCurrency(cost.totalKnownCost-material-shop-install-sink+share),
   missingCostItems,findings:findings.map(f=>isGeneralTakeoffSection(area)&&f.destination==='cost'?{...f,destination:'area'}:f)});
 }
 const {summary,material,sink,other}=lineBreakdown(lines);
 const shop=entered(area.scope?.shopCostOverride),install=entered(area.scope?.installCostOverride);
 const knownCost=roundCurrency(summary.knownInternalCost+shop+install+share);
 const tracked=summary.costRequiredLineCount>0||knownCost!==0||missingShare||summary.lines.some(l=>l.internalCost!==undefined);
 const missingCostItems:string[]=missingShare?['Allocated project costs']:[];
 const findings=areaEstimateFindings(quote,area,today);
 const missing=summary.costRequiredLineCount-summary.costedLineCount;
 if(missing>0){missingCostItems.push('Missing internal line costs');findings.push({id:area.id+':lines',areaId:area.id,label:'Incomplete line costs',
  detail:missing+' priced line(s) need a private cost.',destination:'cost'});}
 if(findings.some(f=>f.id.endsWith(':dimensions')))missingCostItems.push('Piece dimensions');
 if(invalidPool){missingCostItems.push('Shared slab pool');findings.push({id:area.id+':pool',areaId:area.id,label:'Review shared slab pool',
  detail:'The saved slab purchasing group no longer matches these Areas.',destination:'material'});}
 return finishRow({...common,tracked,complete:tracked&&missingCostItems.length===0,
  knownCost,material,shop,install,sink,other:roundCurrency(other+share),missingCostItems,findings});
}

export function quoteEstimateOverview(quote:Quote,today=new Date()){
 const resolved=projectCostLines(quote);
 const allocations=projectCostAllocations(quote,resolved);
 const resolvedById=new Map(resolved.map(line=>[line.id,line]));
 const invalidPoolIds=new Set(effectiveQuoteSlabEstimates(quote).filter(p=>!p.valid).flatMap(p=>p.pool.sectionIds));
 const rows=quote.sections.filter(s=>!isGeneralTakeoffSection(s)||measuredAreaCostSf(s)>0)
  .map(area=>areaProfitability(quote,area,today,invalidPoolIds,allocations));
 const measuredGeneralIds=new Set(rows.filter(row=>row.measuredSf>0&&quote.sections.some(s=>s.id===row.areaId&&isGeneralTakeoffSection(s))).map(row=>row.areaId));
 const lines=quickGeneralSummary(quote).lines.filter(l=>!l.sectionId||!measuredGeneralIds.has(l.sectionId));
 const {summary,material,sink,other}=lineBreakdown(lines.map(line=>resolvedById.get(line.id)??line));
 const tax=taxFor(lines);
 const tracked=summary.costRequiredLineCount>0||summary.knownInternalCost!==0||summary.lines.some(l=>l.internalCost!==undefined);
 const missing=summary.costRequiredLineCount-summary.costedLineCount;
 const generalSections=quote.sections.filter(s=>isGeneralTakeoffSection(s)&&!measuredGeneralIds.has(s.id));
 const invalidGeneral=generalSections.some(s=>invalidPoolIds.has(s.id)||areaEstimateFindings(quote,s,today).some(f=>f.id.endsWith(':dimensions')));
 const generalShop=generalSections.reduce((n,s)=>n+entered(s.scope?.shopCostOverride),0);
 const generalInstall=generalSections.reduce((n,s)=>n+entered(s.scope?.installCostOverride),0);
 if(lines.length||invalidGeneral||generalShop||generalInstall){
  const missingCostItems=[...(missing?['Missing internal line costs']:[]),...(invalidGeneral?['Review General dimensions or slab pool']:[])];
  const findings:EstimateFinding[]=[];
  if(missing)findings.push({id:'general:cost',areaId:null,label:'Incomplete General costs',
   detail:missing+' General charge(s) need a private cost.',destination:'cost'});
  if(invalidGeneral)findings.push({id:'general:scope',areaId:null,label:'Check General scope',detail:'Review General piece dimensions or slab purchasing groups.',destination:'area'});
  for(const issue of allocations.issues) findings.push({id:issue.lineId+':allocation',areaId:null,label:'Review project cost allocation',
   detail:issue.label+': '+issue.reason,destination:'cost'});
  const {allocated}=allocations;
  const generalTracked=tracked||generalShop>0||generalInstall>0;
  rows.push(finishRow({areaId:null,label:'General charges',measuredSf:0,sales:roundCurrency(lines.reduce((n,l)=>n+quoteLineTotal(l),0)-tax),
   tax,knownCost:roundCurrency(summary.knownInternalCost+generalShop+generalInstall-allocated),material,shop:generalShop,install:generalInstall,sink,other:roundCurrency(other-allocated),
   tracked:generalTracked,complete:generalTracked&&missingCostItems.length===0,missingCostItems,findings}));
 }
 const sum=(key:'knownCost'|'material'|'shop'|'install'|'sink'|'other')=>roundCurrency(rows.reduce((n,r)=>n+r[key],0));
 const total=quoteTotal(quote),totalTax=taxFor(quote.lines),sales=roundCurrency(total-totalTax);
 const knownCost=sum('knownCost'),shop=sum('shop'),install=sum('install'),sinks=sum('sink'),otherCosts=sum('other');
 const staleSourcing=sourcingNeedsRefresh(quote);
 const hasCost=rows.some(r=>r.tracked),complete=hasCost&&!staleSourcing&&rows.every(r=>r.missingCostItems.length===0);
 const spread=complete?roundCurrency(sales-knownCost):undefined;
 return {total,tax:totalTax,sales,knownCost,material:sum('material'),shop,install,sinks,otherCosts,
  production:roundCurrency(shop+install),remaining:roundCurrency(sinks+otherCosts),
  measured:rows.filter(r=>r.measuredSf>0).length,covered:rows.filter(r=>r.measuredSf>0&&r.complete).length,
  complete,tracked:hasCost,spread,marginPercent:spread!==undefined&&sales>0?Math.round(spread/sales*1000)/10:undefined,
  findings:[...rows.flatMap(r=>r.findings),...(staleSourcing?[{id:'general:sourcing',areaId:null,
   label:'Refresh sourcing selection',detail:'Takeoffs changed after the supplier option was applied.',destination:'cost' as const}]:[])],rows};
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
 const snapshot=reference?.snapshot,evidence=materialBuyingEvidence(reference,today),award=scope?.sourcingAward;
 const date=award?supplierPriceDateEvidence(award.priceDate,today):evidence;
 const projection=columns.cost||columns.review||columns.material?projectAreaCost(quote,area):undefined;
 const result=columns.cost||columns.review?areaProfitability(quote,area,today):undefined;
 const facts:AreaColumnFact[]=[];
 const add=(label:string,value:string,destination:EstimateDestination,warning=false)=>facts.push({label,value,destination,warning});
 if(columns.material){
  add('Supplier',award?.supplier??snapshot?.supplier??'Not set','material');
  add('Buying $/SF',money(award?projection?.effectiveMaterialCostPerSf:evidence.costPerSf),'material',!award&&evidence.costPerSf===undefined);
  add('Slab unit cost',money(projection?.slabCost),'cost');
  add('Price effective',date.effectiveDate??'Undated','material',date.stale||!date.effectiveDate);
 }
 if(columns.selling){
  const primary=data.primary;
  add('Sell basis',!primary?'Not priced':primary.pricingMode==='quantity-rate'?'Quantity × rate':
   primary.pricingMode==='slab-multiplier'?'Slab multiplier':primary.pricingMode==='direct'?'Fixed price':'Notes only','price');
  add('Sell / SF',data.billedSf>0&&primary?.includeInTotal?money(data.materialPrice/data.billedSf):'—','price');
 }
 if(columns.cost&&projection&&result){
  add('Material buying',money(result.measuredSf>0?projection.materialCost:result.material),'cost',result.measuredSf>0&&projection.materialCost===undefined);
  add('Shop cost',money(result.measuredSf>0?projection.shopCost:result.shop),'cost',result.measuredSf>0&&projection.shopCost===undefined);
  add('Install cost',money(result.measuredSf>0?projection.installCost:result.install),'cost',result.measuredSf>0&&projection.installCost===undefined);
  add('Known cost',money(result.knownCost)+(result.complete?'':' · partial'),'cost',!result.complete);
  add('Margin',result.marginPercent===undefined?'Incomplete':result.marginPercent.toFixed(1)+'%','cost',!result.complete);
 }
 if(columns.technical){
  add('Pieces',numeric(scope?.takeoffPieces?.filter(p=>!p.excludedFromQuote).reduce((n,p)=>n+p.count,0)),'sf');
  add('Miter (IN)',numeric(scope?.miterInches,' in'),'sf');
  add('Splash (LF)',numeric(scope?.splashLf,' LF'),'sf');
  add('Cutouts',numeric(scope?.cutoutCount),'sf');
 }
 if(columns.review){
  const issues=result?.findings??[];
  const costBasis=projection?.costSource==='manual'?'Entered buying total':
   projection?.costSource==='slab'?'Slab buying estimate':
   projection?.costSource==='derived-sf'?'Derived SF cost':'Unknown buying cost';
  add('Cost basis',data.measuredSf>0?costBasis:'Line costs','cost',data.measuredSf>0&&projection?.costSource==='unknown');
  add('Estimate status',issues.length?issues.length+' to review':data.measuredSf>0?'Cost inputs covered':'No measured scope',
   issues[0]?.destination??'cost',issues.length>0);
 }
 return facts;
}
