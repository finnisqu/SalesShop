import type {Quote,QuoteLineMaterialReference} from '../types/quote';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {patchQuoteTakeoffMaterial,upsertProjectMaterial} from './quoteTakeoffsLite';

export type AreaMaterialEdit =
 | {kind:'assign';label:string;reference?:QuoteLineMaterialReference}
 | {kind:'copy';fromAreaId:string}
 | {kind:'clear'};

export function applyQuoteAreaMaterials(quote:Quote,ids:readonly string[],edit:AreaMaterialEdit):
 {quote:Quote;count:number}|null {
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')return null;
 const selected=new Set(ids);
 if(!selected.size||selected.size!==ids.length)return null;
 const areas=quote.sections.filter(area=>!isGeneralTakeoffSection(area));
 const targets=areas.filter(area=>selected.has(area.id));
 // No partial update if a selected Area has been removed or is General.
 if(targets.length!==selected.size)return null;
 let label='',reference:QuoteLineMaterialReference|undefined;
 if(edit.kind==='copy'){
  const source=areas.find(area=>area.id===edit.fromAreaId);
  label=source?.scope?.takeoffMaterial?.trim().slice(0,300)??'';
  reference=source?.scope?.takeoffMaterialReference;
 }else if(edit.kind==='assign'){
  label=edit.label.trim().slice(0,300);
  reference=edit.reference;
 }
 if(edit.kind!=='clear'&&!label)return null;
 // Reuse the single Area mapping: only explicit live SF rows follow the
 // material selection. Selling rates, quantities and manual lines stay put.
 let next=quote;
 for(const area of targets)next=patchQuoteTakeoffMaterial(next,area.id,label,reference);
 if(reference?.materialId)next=upsertProjectMaterial(next,label,reference);
 return {quote:next,count:targets.length};
}
