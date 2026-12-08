import {roundCurrency,type Quote,type QuoteLine} from '../types/quote';
import {measuredAreaCostSf,projectAreaCost} from './quoteAreaCost';
import {isLinkedProjectCostBasis,projectCostMetadata} from './quoteProjectCosts';
import {quoteSharedSlabEstimates} from './quoteSharedSlabs';
import {isValidTakeoffPiece} from './quoteTakeoffsLite';

/** Explicit dependencies on upstream takeoffs and buying costs. Ledger totals
 * cannot feed into either basis, so the percentage cannot compound itself. */
export function projectCostSources(quote:Quote,includeMaterial:boolean){
 const measurements=quote.sections.map(area=>({area,sf:measuredAreaCostSf(area)}));
 const hasInvalidGeometry=quote.sections.some(area=>area.scope?.takeoffPieces?.some(piece=>
  !piece.excludedFromQuote&&!isValidTakeoffPiece(piece)));
 const measured=measurements.filter(entry=>entry.sf>0);
 const measuredSf=!hasInvalidGeometry&&measured.length?roundCurrency(measured.reduce((total,entry)=>total+entry.sf,0)):undefined;
 let materialCost:number|undefined;
 if(includeMaterial&&measuredSf!==undefined){
  const hasInvalidPool=quoteSharedSlabEstimates(quote).some(pool=>!pool.valid);
  if(!hasInvalidPool){
   const costs=measured.map(({area})=>projectAreaCost(quote,area).materialCost);
   if(costs.every(cost=>cost!==undefined))materialCost=roundCurrency(costs.reduce((total,cost)=>total+cost,0));
  }
 }
 return {measuredSf,materialCost,measured};
}

/** Resolve private costs for display and estimating without writing derived
 * quantities into the saved quote or replacing the supplier inputs. */
export function projectCostLines(quote:Quote,lines=quote.lines):QuoteLine[]{
 const linked=lines.filter(line=>isLinkedProjectCostBasis(projectCostMetadata(line)?.basis));
 if(!linked.length)return lines;
 const sources=projectCostSources(quote,linked.some(line=>projectCostMetadata(line)?.basis==='material-percent'));
 const linkedIds=new Set(linked.map(line=>line.id));
 return lines.map(line=>{
  if(!linkedIds.has(line.id))return line;
  const percentage=projectCostMetadata(line)?.basis==='material-percent';
  const quantity=percentage?sources.materialCost:sources.measuredSf;
  const rate=line.unitCost;
  const total=quantity!==undefined&&rate!==undefined?quantity*rate/(percentage?100:1):undefined;
  return {...line,quantity,unitCost:undefined,
   internalCost:total!==undefined&&Number.isFinite(total)&&total>=0&&total<=100_000_000?roundCurrency(total):undefined};
 });
}


/** Apportion the known ledger subtotal for review without adding Area costs.
 * Rounding cumulative shares makes the displayed allocations sum to cents. */
export function allocateProjectCostsBySf(quote:Quote,knownCost:number){
 const {measured,measuredSf}=projectCostSources(quote,false);
 if(measuredSf===undefined||!Number.isFinite(knownCost)||knownCost<0)return [];
 const totalSf=measured.reduce((total,entry)=>total+entry.sf,0),cents=Math.round(knownCost*100);
 let cumulativeSf=0,allocated=0;
 return measured.map(({area,sf},index)=>{
  cumulativeSf+=sf;
  const cumulativeCents=index===measured.length-1?cents:Math.round(cents*cumulativeSf/totalSf);
  const amount=(cumulativeCents-allocated)/100;
  allocated=cumulativeCents;
  return {areaId:area.id,label:area.title,sf,amount};
 });
}
