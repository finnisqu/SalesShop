import {sourcingReplacesProjectCost,withoutReplacedSourcingCost} from './quoteSourcingState';
import {roundCurrency,type ProjectCostBasis,type Quote,type QuoteLine} from '../types/quote';
import {measuredAreaCostSf,projectAreaCost} from './quoteAreaCost';
import {summarizeQuoteInternalPricing} from './quoteInternalPricing';
import {isLinkedProjectCostBasis,isPercentProjectCostBasis,projectCostMetadata,projectCostAllocationAreaIds,validProjectCostAllocation} from './quoteProjectCosts';
import {quoteSharedSlabEstimates} from './quoteSharedSlabs';
import {isValidTakeoffPiece,totalBillableSplashLf} from './quoteTakeoffsLite';

export function projectCostSources(quote:Quote,includeMaterial:boolean){
 const measurements=quote.sections.map(area=>({
  area,sf:measuredAreaCostSf(area),valid:!area.scope?.takeoffPieces?.some(piece=>
   !piece.excludedFromQuote&&!isValidTakeoffPiece(piece)),
 }));
 const measured=measurements.filter(entry=>entry.sf>0);
 const measuredSf=measurements.every(entry=>entry.valid)&&measured.length
  ?roundCurrency(measured.reduce((total,entry)=>total+entry.sf,0)):undefined;
 let materialCost:number|undefined;
 if(includeMaterial&&measuredSf!==undefined&&!quoteSharedSlabEstimates(quote).some(pool=>!pool.valid)){
  materialCost=sumKnown(measured.map(({area})=>projectAreaCost(quote,area).materialCost));
 }
 return {measuredSf,materialCost,measured,measurements};
}

function sumKnown(values:(number|undefined)[]){
 return values.length&&values.every((value):value is number=>value!==undefined&&Number.isFinite(value)&&value>=0)
  ?roundCurrency(values.reduce<number>((total,value)=>total+value,0)):undefined;
}

function resolveBases(quote:Quote,bases:Set<ProjectCostBasis>){
 const {measuredSf,materialCost,measured,measurements}=projectCostSources(quote,bases.has('material-percent'));
 const result:Partial<Record<ProjectCostBasis,number>>={'measured-sf':measuredSf,'material-percent':materialCost};
 if(bases.has('production-percent')&&measuredSf!==undefined){
  result['production-percent']=sumKnown(measured.flatMap(({area})=>{
   const cost=projectAreaCost(quote,area);
   return [cost.shopCost,cost.installCost];
  }));
 }
 if(bases.has('purchased-slabs')&&measuredSf!==undefined&&!quoteSharedSlabEstimates(quote).some(pool=>!pool.valid)){
  const slabAreas=measured.filter(({area})=>{
   if(area.scope?.sourcingAward)return area.scope.sourcingAward.purchaseUnits!==undefined;
   const format=area.scope?.takeoffMaterialReference?.snapshot?.formatKind;
   return !format||format==='slab'||format==='half-slab';
  });
  result['purchased-slabs']=sumKnown(slabAreas.map(({area})=>projectAreaCost(quote,area).purchaseSlabs));
 }
 if(bases.has('splash-lf')){
  const areas=measurements.filter(({area})=>Array.isArray(area.scope?.takeoffPieces));
  if(areas.length&&areas.every(entry=>entry.valid))
   result['splash-lf']=totalBillableSplashLf(areas.flatMap(({area})=>area.scope!.takeoffPieces!));
 }
 if(bases.has('sink-each')){
  const areas=quote.sections.filter(area=>Array.isArray(area.scope?.takeoffSinks));
  result['sink-each']=sumKnown(areas.map(area=>area.scope!.takeoffSinks!
   .filter(sink=>!sink.excludedFromContract).reduce((total,sink)=>
    Number.isInteger(sink.count)&&sink.count>=1?total+sink.count:NaN,0)));
 }
 return result;
}

function resolveLinkedLine(line:QuoteLine,basis:ProjectCostBasis,quantity:number|undefined):QuoteLine{
 const rate=line.unitCost;
 const total=quantity!==undefined&&rate!==undefined?quantity*rate/(isPercentProjectCostBasis(basis)?100:1):undefined;
 return {...line,quantity,unitCost:undefined,
  internalCost:total!==undefined&&Number.isFinite(total)&&total>=0&&total<=100_000_000?roundCurrency(total):undefined};
}

/** Resolve takeoff bases first. Ledger percentages may depend on that first
 * pass, never on a second-pass percentage, which prevents cycles. */
export function projectCostLines(quote:Quote,lines=quote.lines):QuoteLine[]{
 const replaced=new Set(quote.lines.filter(line=>sourcingReplacesProjectCost(quote,line)).map(line=>line.id));
 const activeLines=replaced.size?lines.map(line=>replaced.has(line.id)?withoutReplacedSourcingCost(line):line):lines;
 const ledger=quote.lines.filter(line=>projectCostMetadata(line)&&!replaced.has(line.id));
 const bases=new Set(ledger.map(line=>projectCostMetadata(line)!.basis));
 if(!ledger.some(line=>isLinkedProjectCostBasis(projectCostMetadata(line)?.basis)))return activeLines;
 const quantities=resolveBases(quote,bases);
 const firstPass=ledger.flatMap(line=>{
  const basis=projectCostMetadata(line)!.basis;
  if(basis==='ledger-percent')return [];
  return [isLinkedProjectCostBasis(basis)?resolveLinkedLine(line,basis,quantities[basis]):line];
 });
 const upstream=new Map(summarizeQuoteInternalPricing(firstPass).lines.map(line=>[line.lineId,line.internalCost]));
 const byId=new Map(firstPass.map(line=>[line.id,line]));
 return activeLines.map(line=>{
  if(replaced.has(line.id))return line;
  const metadata=projectCostMetadata(line);
  if(metadata?.basis!=='ledger-percent')return byId.get(line.id)??line;
  const ids=metadata.baseLineIds??[];
  const base=ids.length===new Set(ids).size?sumKnown(ids.map(id=>upstream.get(id))):undefined;
  return resolveLinkedLine(line,metadata.basis,base);
 });
}

function splitCents<T>(rows:T[],weight:(row:T)=>number,knownCost:number){
 const totalWeight=rows.reduce((total,row)=>total+weight(row),0),cents=Math.round(knownCost*100);
 if(!Number.isFinite(totalWeight)||totalWeight<=0||!Number.isSafeInteger(cents)||cents<0)return [];
 let cumulative=0,allocated=0;
 return rows.map((row,index)=>{
  cumulative+=weight(row);
  const rounded=index===rows.length-1?cents:Math.round(cents*cumulative/totalWeight);
  const amount=(rounded-allocated)/100;
  allocated=rounded;
  return {...row,amount};
 });
}

export function allocateProjectCostsBySf(quote:Quote,knownCost:number){
 const {measured,measuredSf}=projectCostSources(quote,false);
 if(measuredSf===undefined)return [];
 return splitCents(measured.map(({area,sf})=>({areaId:area.id,label:area.title,sf})),row=>row.sf,knownCost);
}

export function projectCostAllocationPreview(quote:Quote,line:QuoteLine,cost:number|undefined){
 const rule=projectCostMetadata(line)?.allocation;
 if(!rule)return {shares:[]};
 if(cost===undefined)return {shares:[],reason:'Complete the cost basis before allocating.'};
 if(!validProjectCostAllocation(quote,rule))return {shares:[],reason:'Review the selected Areas and weights.'};
 const selected=rule.mode==='sf'?rule.areaIds.map(areaId=>({areaId,weight:undefined})):rule.weights;
 const rows=selected.map(({areaId,weight})=>{
  const area=quote.sections.find(item=>item.id===areaId)!;
  const invalid=area.scope?.takeoffPieces?.some(piece=>!piece.excludedFromQuote&&!isValidTakeoffPiece(piece));
  return {areaId,label:area.title,weight:weight??(invalid?0:measuredAreaCostSf(area))};
 });
 if(rows.some(row=>row.weight<=0))return {shares:[],reason:'Complete measurements for the selected Areas.'};
 return {shares:splitCents(rows,row=>row.weight,cost)};
}

/** Gather allocations for the private estimate. Unresolved allocations of
 * known costs are left in General until their destinations can be reconciled. */
export function projectCostAllocations(quote:Quote,resolved?:QuoteLine[]){
 const allocatedByArea=new Map<string,number>();
 const missingAreas=new Set<string>();
 const issues:{lineId:string;label:string;reason:string}[]=[];
 let allocated=0;
 const lines=quote.lines.filter(line=>line.includeInTotal&&!sourcingReplacesProjectCost(quote,line)&&projectCostMetadata(line)?.allocation);
 if(lines.length){
  const resolvedCosts=new Map((resolved??projectCostLines(quote,lines)).map(line=>[line.id,line]));
  const amounts=new Map(summarizeQuoteInternalPricing(lines.map(line=>resolvedCosts.get(line.id)??line))
   .lines.map(line=>[line.lineId,line.internalCost]));
  for(const line of lines){
   const rule=projectCostMetadata(line)!.allocation!;
   const cost=amounts.get(line.id);
   if(cost===undefined){
    projectCostAllocationAreaIds(rule).forEach(id=>missingAreas.add(id));
    continue;
   }
   const preview=projectCostAllocationPreview(quote,line,cost);
   if(preview.reason){
    issues.push({lineId:line.id,label:line.description,reason:preview.reason});
    continue;
   }
   for(const share of preview.shares){
    allocatedByArea.set(share.areaId,roundCurrency((allocatedByArea.get(share.areaId)??0)+share.amount));
   }
   allocated=roundCurrency(allocated+cost);
  }
 }
 return {allocatedByArea,missingAreas,issues,allocated};
}
