import {roundCurrency,type ProjectCostAllocation,type ProjectCostMetadata,type Quote,type QuoteLine} from '../types/quote';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';

export const projectCostCategories={
 freight:'Freight',tariff:'Tariff',handling:'Handling',equipment:'Equipment',overhead:'Overhead',other:'Other',
} satisfies Record<ProjectCostMetadata['category'],string>;
export const projectCostBases={
 flat:'Flat amount',sf:'Square foot',slab:'Slab',each:'Each',lf:'Linear foot',container:'Container',building:'Building',
 'measured-sf':'Measured project SF','material-percent':'% of measured material buying',
 'purchased-slabs':'Purchased slab units','splash-lf':'Billable backsplash LF','sink-each':'Included sink count',
 'production-percent':'% of measured fabrication and installation','ledger-percent':'% of selected ledger costs',
} satisfies Record<ProjectCostMetadata['basis'],string>;

const linkedProjectCostBases=new Set<ProjectCostMetadata['basis']>([
 'measured-sf','material-percent','purchased-slabs','splash-lf','sink-each','production-percent','ledger-percent',
]);
export function isPercentProjectCostBasis(basis:ProjectCostMetadata['basis']){
 return basis==='material-percent'||basis==='production-percent'||basis==='ledger-percent';
}

export function isLinkedProjectCostBasis(basis:ProjectCostMetadata['basis']|undefined){
 return basis!==undefined&&linkedProjectCostBases.has(basis);
}

export function projectCostMetadata(line:QuoteLine){
 return line.rateReference?.estimate?.projectCost;
}

export type ProjectCostInput=ProjectCostMetadata&{name:string;quantity?:number;cost?:number};

const validValue=(value:number|undefined)=>value===undefined||
 (Number.isFinite(value)&&value>=0&&value<=100_000_000);

export function projectCostAllocationAreaIds(allocation:ProjectCostAllocation){
 return allocation.mode==='sf'?(Array.isArray(allocation.areaIds)?allocation.areaIds:[]):
  Array.isArray(allocation.weights)?allocation.weights.map(row=>row?.areaId):[];
}

export function validProjectCostAllocation(quote:Quote,allocation:ProjectCostAllocation){
 if(allocation.mode!=='sf'&&allocation.mode!=='weighted')return false;
 const ids=projectCostAllocationAreaIds(allocation);
 const eligible=new Set(quote.sections.filter(area=>!isGeneralTakeoffSection(area)).map(area=>area.id));
 return ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>eligible.has(id))&&
  (allocation.mode==='sf'||allocation.weights.every(row=>row.weight>0&&validValue(row.weight)));
}

export function writeProjectCost(quote:Quote,id:string|undefined,input:ProjectCostInput|null,
 makeId=()=>`line_${crypto.randomUUID()}`):Quote|null{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')return null;
 const existing=id===undefined?undefined:quote.lines.find(line=>line.id===id&&projectCostMetadata(line));
 if(id!==undefined&&!existing)return null;
 if(input===null)return existing?{...quote,lines:quote.lines.filter(line=>line!==existing)}:null;
 const {category,basis,status,cost,allocation}=input;
 const baseLineIds=basis==='ledger-percent'?input.baseLineIds??[]:undefined;
 if(baseLineIds){
  const eligible=new Set(quote.lines.filter(line=>line.id!==id&&line.includeInTotal&&projectCostMetadata(line)?.basis!=='ledger-percent'&&projectCostMetadata(line)).map(line=>line.id));
  if(!baseLineIds.length||new Set(baseLineIds).size!==baseLineIds.length||baseLineIds.some(baseId=>!eligible.has(baseId)))return null;
 }
 // A cost referenced by another cost must remain an eligible upstream basis.
 if(id&&basis==='ledger-percent'&&quote.lines.some(line=>projectCostMetadata(line)?.baseLineIds?.includes(id)))return null;
 if(allocation&&!validProjectCostAllocation(quote,allocation))return null;
 const description=input.name.trim();
 const linked=isLinkedProjectCostBasis(basis);
 const quantity=basis==='flat'||linked?undefined:input.quantity;
 if(!description||description.length>150||!Object.hasOwn(projectCostCategories,category)||
   !Object.hasOwn(projectCostBases,basis)||(status!=='estimated'&&status!=='confirmed')||
   !validValue(cost)||!validValue(quantity)||(isPercentProjectCostBasis(basis)&&cost!==undefined&&cost>100))return null;
 const costTotal=basis==='flat'?cost:cost!==undefined&&quantity!==undefined?cost*quantity:undefined;
 if(!validValue(costTotal)||(status==='confirmed'&&costTotal===undefined))return null;
 const line:QuoteLine={
  id:existing?.id??makeId(),kind:'item',description,pricingMode:'none',
  quantity,unitCost:basis==='flat'?undefined:cost,internalCost:basis==='flat'&&cost!==undefined?roundCurrency(cost):undefined,
  internalOnlyCost:true,customerVisible:false,includeInTotal:existing?.includeInTotal??true,
  rateReference:{estimate:{projectCost:{category,basis,status,
   ...(allocation?{allocation:structuredClone(allocation)}:{}),...(baseLineIds?{baseLineIds:[...baseLineIds]}:{})}}},
 };
 return {...quote,lines:existing?quote.lines.map(item=>item===existing?line:item):[...quote.lines,line]};
}
