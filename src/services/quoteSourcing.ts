import {roundCurrency,type Quote,type QuoteLine,type QuoteSourcingOption,type QuoteSourcingState} from '../types/quote';
import {measuredAreaCostSf} from './quoteAreaCost';
import {quoteEstimateOverview} from './quoteEstimateOverview';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {sourcingGeometryKey,sourcingState,sourcingStateLine} from './quoteSourcingState';
import {isValidTakeoffPiece} from './quoteTakeoffsLite';

const validInput=(value:number,min=0,max=100_000_000)=>Number.isFinite(value)&&value>=min&&value<=max;
const text=(value:string,max:number)=>typeof value==='string'&&!!value.trim()&&value.length<=max;
const date=(value:string)=>{
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
};

export function validSourcingOption(option:QuoteSourcingOption){
 return text(option.id,120)&&text(option.name,100)&&['domestic','cut-to-size','other'].includes(option.method)&&
  validInput(option.targetMarginPercent,0,95)&&option.offers.length>0&&option.offers.length<=50&&
  new Set(option.offers.map(offer=>offer.id)).size===option.offers.length&&option.offers.every(offer=>
   text(offer.id,120)&&text(offer.supplier,120)&&text(offer.reference,150)&&date(offer.priceDate)&&
   offer.areaIds.length>0&&offer.areaIds.length<=1000&&new Set(offer.areaIds).size===offer.areaIds.length&&
   ['slab','measured-sf','lot'].includes(offer.basis)&&validInput(offer.cost)&&validInput(offer.freight)&&
   validInput(offer.tariffPercent,0,100)&&
   (offer.fabricationPerSf===undefined||validInput(offer.fabricationPerSf))&&
   (offer.basis!=='slab'||(validInput(offer.slabSf??0,.01)&&validInput(offer.yieldPercent??0,.01,100)&&
    (offer.purchaseUnits===undefined||validInput(offer.purchaseUnits,.01,100_000)))));
}

function withState(quote:Quote,state:QuoteSourcingState,makeId:()=>string):Quote{
 const existing=sourcingStateLine(quote);
 const line:QuoteLine={id:existing?.id??makeId(),kind:'item',description:'Private sourcing options',
  pricingMode:'none',customerVisible:false,includeInTotal:false,internalOnlyCost:true,rateReference:{estimate:{sourcing:state}}};
 return {...quote,lines:existing?quote.lines.map(row=>row===existing?line:row):[...quote.lines,line]};
}

function originalEstimate(quote:Quote):Quote{
 const marker=sourcingStateLine(quote);
 return {...quote,lines:quote.lines.filter(line=>line!==marker),
  sections:quote.sections.map(area=>area.scope?.sourcingAward?
   {...area,scope:{...area.scope,sourcingAward:undefined}}:area)};
}

type Plan={quote:Quote;measuredSf:number}|{reason:string};
export function planSourcingOption(quote:Quote,option:QuoteSourcingOption,selectedAt:string):Plan{
 if(!validSourcingOption(option))return {reason:'Complete the supplier, quote reference, price date, scope and cost inputs.'};
 const baseline=originalEstimate(quote);
 if(baseline.sections.some(area=>area.scope?.takeoffPieces?.some(piece=>!piece.excludedFromQuote&&!isValidTakeoffPiece(piece))))
  return {reason:'Complete the included takeoff measurements first.'};
 const measured=baseline.sections.map(area=>({id:area.id,sf:measuredAreaCostSf(area)})).filter(area=>area.sf>0);
 const sfById=new Map(measured.map(area=>[area.id,area.sf]));
 const assigned=option.offers.flatMap(offer=>offer.areaIds);
 if(!measured.length||assigned.length!==measured.length||new Set(assigned).size!==measured.length||assigned.some(id=>!sfById.has(id)))
  return {reason:'Assign every measured Area to exactly one supplier offer.'};
 const awards=new Map<string,NonNullable<NonNullable<Quote['sections'][number]['scope']>['sourcingAward']>>();
 for(const offer of option.offers){
  const totalSf=offer.areaIds.reduce((total,id)=>total+sfById.get(id)!,0);
  const usableSf=offer.basis==='slab'?offer.slabSf!*offer.yieldPercent!/100:undefined;
  const units=usableSf===undefined?undefined:offer.purchaseUnits??Math.ceil(totalSf/usableSf);
  if(units!==undefined&&(!validInput(units,.01,100_000)||units*usableSf!<totalSf-1e-8))
   return {reason:offer.supplier+' needs a valid purchase quantity that covers the usable slab SF.'};
  if(offer.fabricationPerSf!==undefined&&!validInput(offer.fabricationPerSf*totalSf))
   return {reason:'A calculated fabrication cost is outside the supported range.'};
  const material=roundCurrency(offer.cost*(units??(offer.basis==='measured-sf'?totalSf:1)));
  const tariff=roundCurrency(material*offer.tariffPercent/100);
  if(!validInput(material)||!validInput(tariff))return {reason:'A calculated supplier cost is outside the supported range.'};
  let allocatedSf=0,previousMaterial=0,previousFreight=0,previousTariff=0;
  for(const [index,id] of offer.areaIds.entries()){
   const sf=sfById.get(id)!;
   allocatedSf+=sf;
   const share=index===offer.areaIds.length-1?1:allocatedSf/totalSf;
   const throughMaterial=roundCurrency(material*share),throughFreight=roundCurrency(offer.freight*share);
   const throughTariff=roundCurrency(tariff*share);
   awards.set(id,{offerId:offer.id,supplier:offer.supplier,reference:offer.reference,priceDate:offer.priceDate,
    material:roundCurrency(throughMaterial-previousMaterial),freight:roundCurrency(throughFreight-previousFreight),
    tariff:roundCurrency(throughTariff-previousTariff),
    fabrication:offer.fabricationPerSf===undefined?undefined:roundCurrency(offer.fabricationPerSf*sf),
    purchaseUnits:units===undefined?undefined:units*sf/totalSf,
    purchasedSf:units===undefined?undefined:units*offer.slabSf!*sf/totalSf,
    assumedYield:offer.yieldPercent===undefined?undefined:offer.yieldPercent/100});
   previousMaterial=throughMaterial;previousFreight=throughFreight;previousTariff=throughTariff;
  }
 }
 const projected={...baseline,sections:baseline.sections.map(area=>awards.has(area.id)?
  {...area,scope:{...area.scope,sourcingAward:awards.get(area.id)}}:area)};
 const state={options:sourcingState(quote)?.options??[],
  selected:{option:structuredClone(option),geometryKey:sourcingGeometryKey(baseline),selectedAt}};
 const markerId=sourcingStateLine(quote)?.id??'private-sourcing';
 return {quote:withState(projected,state,()=>markerId),measuredSf:measured.reduce((total,area)=>total+area.sf,0)};
}

export function compareSourcingOptions(quote:Quote){
 const baseline=quoteEstimateOverview(originalEstimate(quote));
 return {baseline,options:(sourcingState(quote)?.options??[]).map(option=>{
  const plan=planSourcingOption(quote,option,quote.updatedAt);
  if('reason' in plan)return {option,reason:plan.reason};
  const estimate=quoteEstimateOverview(plan.quote);
  const awards=plan.quote.sections.flatMap(area=>area.scope?.sourcingAward?[area.scope.sourcingAward]:[]);
  const freight=roundCurrency(awards.reduce((total,award)=>total+award.freight,0));
  const tariff=roundCurrency(awards.reduce((total,award)=>total+award.tariff,0));
  return {option,estimate,freight,tariff,measuredSf:plan.measuredSf,
   targetSell:estimate.complete?roundCurrency(estimate.knownCost/(1-option.targetMarginPercent/100)):undefined};
 })};
}

export type QuoteSourcingEdit = {kind:'save';option:QuoteSourcingOption}|{kind:'remove';id:string}|
 {kind:'select';id:string}|{kind:'original'};

export function writeQuoteSourcing(quote:Quote,edit:QuoteSourcingEdit,date:string,makeId=()=>`line_${crypto.randomUUID()}`):Quote|null{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')return null;
 const state=sourcingState(quote)??{options:[]};
 if(edit.kind==='save'){
  if(!validSourcingOption(edit.option))return null;
  const options=state.options.some(option=>option.id===edit.option.id)?
   state.options.map(option=>option.id===edit.option.id?structuredClone(edit.option):option):
   [...state.options,structuredClone(edit.option)];
  return options.length<=12?withState(quote,{...state,options},makeId):null;
 }
 if(edit.kind==='remove'){
  if(state.selected?.option.id===edit.id||!state.options.some(option=>option.id===edit.id))return null;
  return withState(quote,{...state,options:state.options.filter(option=>option.id!==edit.id)},makeId);
 }
 if(edit.kind==='original'){
  if(!state.selected)return null;
  return withState({...originalEstimate(quote),lines:quote.lines},{options:state.options},makeId);
 }
 const selected=state.options.find(option=>option.id===edit.id);
 if(!selected)return null;
 const plan=planSourcingOption(quote,selected,date);
 return 'reason' in plan?null:plan.quote;
}
