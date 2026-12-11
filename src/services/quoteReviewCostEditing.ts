import {projectCostMetadata} from './quoteProjectCosts';
import type {Quote,QuoteAreaScope} from '../types/quote';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {summarizeQuoteInternalPricing} from './quoteInternalPricing';
import {takeoffSinkIncludedInQuote} from './quoteTakeoffsLite';

const keys=['shopCostRateSf','installCostRateSf','shopCostOverride','installCostOverride',
 'slabCostOverride','slabAreaOverrideSf','slabPurchaseQuantityOverride'] as const;
type ScopeKey=typeof keys[number];
export type ReviewCostField={
 key:string;label:string;value?:number;placeholder?:string;group:'Core costs'|'Slab & production overrides'|'Charged sinks'|'Other priced work';
};
export type ReviewCostEdit={key:string;value:number|undefined};
const labels:Record<ScopeKey,string>={shopCostRateSf:'Shop / fabrication $/SF',installCostRateSf:'Installation $/SF',
 shopCostOverride:'Shop cost total override',installCostOverride:'Installation cost total override',
 slabCostOverride:'Buying cost per slab',slabAreaOverrideSf:'Slab size override (SF)',slabPurchaseQuantityOverride:'Purchased slabs override'};
const present=(value:number|undefined)=>value!==undefined&&Number.isFinite(value);

export function reviewCostPrimary(quote:Quote,areaId:string){
 const lines=quote.lines.filter(line=>line.sectionId===areaId);
 return lines.find(line=>line.quantitySource?.syncMode==='live'&&line.quantitySource.field==='countertopSf')
   ??lines.find(line=>line.kind==='material'&&!line.takeoffSinkId);
}
export function reviewCostFields(quote:Quote,areaId:string|null):ReviewCostField[]{
 const area=areaId===null?undefined:quote.sections.find(section=>section.id===areaId&&!isGeneralTakeoffSection(section));
 if(areaId!==null&&!area)return [];
 const primary=area&&reviewCostPrimary(quote,area.id);
 const fields:ReviewCostField[]=area?keys.map((key,i)=>({key:'scope:'+key,label:labels[key],
  value:area.scope?.[key],group:i<2?'Core costs':'Slab & production overrides'})):[];
 if(primary)fields.unshift({key:'line:'+primary.id,label:'Material buying total override',
  value:primary.internalCost,placeholder:'Use slab or catalog cost',group:'Core costs'});
 if(area)for(const [i,sink] of (area.scope?.takeoffSinks??[]).entries()){
  if(!takeoffSinkIncludedInQuote(quote,area.id,sink.id)||!(sink.count>0))continue;
  const unit=sink.sinkReference?.snapshot?.internalCost;
  fields.push({key:'sink:'+sink.id,label:(sink.name||'Sink '+(i+1))+' · buying cost each',
   value:sink.internalCostOverride,placeholder:present(unit)?String(unit):undefined,group:'Charged sinks'});
 }
 const generalIds=new Set(quote.sections.filter(isGeneralTakeoffSection).map(s=>s.id));
 const lines=quote.lines.filter(line=>area?line.sectionId===area.id&&line!==primary&&!line.takeoffSinkId:
  !line.sectionId||generalIds.has(line.sectionId));
 const byId=new Map(lines.map(line=>[line.id,line]));
 for(const [i,cost] of summarizeQuoteInternalPricing(lines).lines.entries()){
  const line=byId.get(cost.lineId)!;
  if(!cost.requiresCost||projectCostMetadata(line))continue;
  fields.push({key:'line:'+line.id,label:(line.description.trim()||'Charge '+(i+1))+' · buying total',
   value:line.internalCost,placeholder:present(cost.internalCost)?String(cost.internalCost):undefined,group:'Other priced work'});
 }
 return fields;
}

/** Only private override values change; never touch quantities, scope selections,
 * published/customer fields, selling rates, sell mode, or managed sink lines. */
export function applyReviewCostEdits(quote:Quote,areaId:string|null,edits:readonly ReviewCostEdit[]):Quote|null{
 if(!edits.length||quote.documentType==='pricing-schedule')return null;
 const fields=new Map(reviewCostFields(quote,areaId).map(field=>[field.key,field]));
 const seen=new Set<string>(),scope:Partial<QuoteAreaScope>={},lines=new Map<string,number|undefined>(),sinks=new Map<string,number|undefined>();
 for(const {key,value} of edits){
  if(!fields.has(key)||seen.has(key))return null;
  const count=key==='scope:slabPurchaseQuantityOverride'||key==='scope:slabAreaOverrideSf';
  if(value!==undefined&&(!Number.isFinite(value)||value<0||value>(key.endsWith('RateSf')?10000:100000000)||(count&&value<=0)))return null;
  const next=value===undefined?undefined:Math.round((value+Number.EPSILON)*100)/100;
  if(count&&next===0)return null;
  seen.add(key);
  if(fields.get(key)?.value===next)continue;
  const i=key.indexOf(':'),kind=key.slice(0,i),id=key.slice(i+1);
  if(kind==='scope')scope[id as ScopeKey]=next;
  else if(kind==='line')lines.set(id,next);
  else if(kind==='sink')sinks.set(id,next);
 }
 if(!Object.keys(scope).length&&!lines.size&&!sinks.size)return quote;
 return {...quote,
  sections:areaId&&(Object.keys(scope).length||sinks.size)?quote.sections.map(area=>area.id!==areaId?area:
   {...area,scope:{...area.scope,...scope,...(sinks.size?{takeoffSinks:area.scope?.takeoffSinks?.map(sink=>
    sinks.has(sink.id)?{...sink,internalCostOverride:sinks.get(sink.id)}:sink)}:{})}}):quote.sections,
  lines:lines.size?quote.lines.map(line=>lines.has(line.id)?{...line,internalCost:lines.get(line.id)}:line):quote.lines};
}
