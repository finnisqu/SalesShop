import {roundCurrency,type ProjectCostMetadata,type Quote,type QuoteLine} from '../types/quote';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';

export const projectCostCategories={
 freight:'Freight',tariff:'Tariff',handling:'Handling',equipment:'Equipment',overhead:'Overhead',other:'Other',
} satisfies Record<ProjectCostMetadata['category'],string>;
export const projectCostBases={
 flat:'Flat amount',sf:'Square foot',slab:'Slab',each:'Each',lf:'Linear foot',container:'Container',building:'Building',
 'measured-sf':'Measured project SF','material-percent':'% of measured material buying',
} satisfies Record<ProjectCostMetadata['basis'],string>;

export function isLinkedProjectCostBasis(basis:ProjectCostMetadata['basis']|undefined){
 return basis==='measured-sf'||basis==='material-percent';
}

export function projectCostMetadata(line:QuoteLine){
 return line.rateReference?.estimate?.projectCost;
}

export type ProjectCostInput=ProjectCostMetadata&{name:string;quantity?:number;cost?:number};

const validValue=(value:number|undefined)=>value===undefined||
 (Number.isFinite(value)&&value>=0&&value<=100_000_000);

export function writeProjectCost(quote:Quote,id:string|undefined,input:ProjectCostInput|null,
 makeId=()=>`line_${crypto.randomUUID()}`):Quote|null{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')return null;
 const existing=id===undefined?undefined:quote.lines.find(line=>line.id===id&&projectCostMetadata(line));
 if(id!==undefined&&!existing)return null;
 if(input===null)return existing?{...quote,lines:quote.lines.filter(line=>line!==existing)}:null;
 const {category,basis,status,cost}=input;
 const description=input.name.trim();
 const linked=isLinkedProjectCostBasis(basis);
 const quantity=basis==='flat'||linked?undefined:input.quantity;
 if(!description||description.length>150||!Object.hasOwn(projectCostCategories,category)||
   !Object.hasOwn(projectCostBases,basis)||(status!=='estimated'&&status!=='confirmed')||
   !validValue(cost)||!validValue(quantity)||(basis==='material-percent'&&cost!==undefined&&cost>100))return null;
 const costTotal=basis==='flat'?cost:cost!==undefined&&quantity!==undefined?cost*quantity:undefined;
 if(!validValue(costTotal)||(status==='confirmed'&&costTotal===undefined))return null;
 const line:QuoteLine={
  id:existing?.id??makeId(),kind:'item',description,pricingMode:'none',
  quantity,unitCost:basis==='flat'?undefined:cost,internalCost:basis==='flat'&&cost!==undefined?roundCurrency(cost):undefined,
  internalOnlyCost:true,customerVisible:false,includeInTotal:existing?.includeInTotal??true,
  rateReference:{estimate:{projectCost:{category,basis,status}}},
 };
 return {...quote,lines:existing?quote.lines.map(item=>item===existing?line:item):[...quote.lines,line]};
}
