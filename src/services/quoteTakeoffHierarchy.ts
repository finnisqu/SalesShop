import {readCadTakeoffSeams} from './cadTakeoffSeams';
import type {Quote,QuoteLayoutOccurrence,QuoteSection,QuoteTakeoffLayout,QuoteTakeoffGroup,QuoteTakeoffPiece,QuoteTakeoffSink} from '../types/quote';
import type {CadLiteTakeoffGroup} from './cadLiteTakeoffImport';
import {quoteIsCommerciallyEditable} from './quoteIntegrity';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {ensureSmartTakeoffLine,isValidTakeoffPiece,newTakeoffPiece,patchQuoteTakeoff,syncFixtureChargeQuantities,withTakeoffSinkCounts} from './quoteTakeoffsLite';

const uid=(kind:string)=>kind+'_'+crypto.randomUUID();
const title=(name:string)=>name.trim().slice(0,150);
const validId=(value:unknown):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=150;
const validName=(value:unknown):value is string=>typeof value==='string'&&!!value.trim()&&value.length<=300;
export const validLayoutQuantity=(value:unknown):value is number=>typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=1000;
export function takeoffLayout(section:QuoteSection):QuoteTakeoffLayout|undefined{
 const value=section.scope?.takeoffLayout;
 if(value&&validId(value.id)&&validName(value.name)&&validLayoutQuantity(value.quantity))return value;
}
export function takeoffGroup(piece:QuoteTakeoffPiece):QuoteTakeoffGroup|undefined{
 const value=piece.takeoffGroup;
 if(value&&validId(value.id)&&validName(value.name))return value;
}
export function layoutAreaTitle(layout:QuoteTakeoffLayout,areaName:string){
 return (title(layout.name)+' · '+title(areaName)).slice(0,300);
}
function occurrenceKey(rows:QuoteLayoutOccurrence[]|undefined){
 return JSON.stringify((rows??[]).map(row=>[row.building,row.floor,row.units]));
}

/** Render each layout once in first-occurrence order, keeping area order within
 * it. Standalone areas remain standalone, in their original relative order. */
export function takeoffLayoutBlocks(sections:readonly QuoteSection[]){
 const blocks:{layout?:QuoteTakeoffLayout;areas:QuoteSection[];inconsistent:boolean}[]=[];
 const byId=new Map<string,typeof blocks[number]>();
 for(const section of sections){
  if(isGeneralTakeoffSection(section))continue;
  const layout=takeoffLayout(section);
  if(!layout){blocks.push({areas:[section],inconsistent:false});continue;}
  let block=byId.get(layout.id);
  if(!block){block={layout,areas:[],inconsistent:false};blocks.push(block);byId.set(layout.id,block);}
  if(block.layout?.quantity!==layout.quantity||block.layout.name!==layout.name||
    block.layout.variant!==layout.variant||occurrenceKey(block.layout.occurrences)!==occurrenceKey(layout.occurrences))block.inconsistent=true;
  block.areas.push(section);
 }
 return blocks;
}
/** Group organizational rows without touching stored order or pricing. */
export function takeoffPieceBlocks(pieces:readonly QuoteTakeoffPiece[]){
 const blocks:{group?:QuoteTakeoffGroup;pieces:QuoteTakeoffPiece[]}[]=[];
 const byId=new Map<string,typeof blocks[number]>();
 for(const piece of pieces){
  const group=takeoffGroup(piece);
  const key=group?.id??'';
  let block=byId.get(key);
  if(!block){block={group,pieces:[]};blocks.push(block);byId.set(key,block);}
  block.pieces.push(piece);
 }
 return blocks;
}
/** Compare real area titles, including CAD layout context, so reimport never
 * silently looks like updating an earlier draft. No raw CAD identity persisted. */
export function countExistingCadAreas(quote:Quote,groups:readonly CadLiteTakeoffGroup[]){
 return groups.filter(group=>quote.sections.some(s=>!isGeneralTakeoffSection(s)&&
  (s.title.trim().toLowerCase()===group.label.trim().toLowerCase()||
   (!!group.layout&&takeoffLayout(s)?.name===group.layout.name&&
    s.title.trim().toLowerCase()===layoutAreaTitle(group.layout,group.areaName??'Unassigned').toLowerCase())))).length;
}
/** Append all selected areas as a single commercial draft mutation.
 * Shared layout/group IDs are generated once per import, independent of
 * identical labels or untrusted IDs in source files. Never import prices. */
export function appendCadHierarchy(quote:Quote,groups:readonly CadLiteTakeoffGroup[],
 acknowledgeMatches:boolean,newId:(kind:string)=>string=uid):{quote:Quote;count:number}|undefined{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule'||!groups.length||
   groups.length>1000||new Set(groups.map(g=>g.id)).size!==groups.length||
   groups.reduce((sum,g)=>sum+g.rows.length,0)>1000||
   (!acknowledgeMatches&&countExistingCadAreas(quote,groups)))return;
 const layouts=new Map<string,QuoteTakeoffLayout>(),pieceGroups=new Map<string,QuoteTakeoffGroup>();
 let next=quote;
 for(const area of groups){
  if(area.blocked||!area.rows.length||!validName(area.label)||
   area.rows.some(row=>!validName(row.name)||!isValidTakeoffPiece({...row,id:''})))return;
  let layout:QuoteTakeoffLayout|undefined;
  if(area.layout){
   const source=area.layout;
   if(!validId(source.id)||!validName(source.name)||!validLayoutQuantity(source.quantity))return;
   if(area.rows.some(row=>row.count!==source.quantity))return;
   layout=layouts.get(source.id);
   if(layout&&(layout.name!==source.name||layout.quantity!==source.quantity))return;
   if(!layout){layout={id:newId('layout'),name:source.name,quantity:source.quantity};layouts.set(source.id,layout);}
  }
  const pieces:QuoteTakeoffPiece[]=[];
  for(const row of area.rows){
   let group:QuoteTakeoffGroup|undefined;
   const sourceGroup=takeoffGroup({...row,id:''});
   if(sourceGroup&&layout){
    // Group identity is local to a layout; each Area displays its own members.
    const key=layout.id+':'+sourceGroup.id;
    group=pieceGroups.get(key);
    if(!group){group={id:newId('group'),name:sourceGroup.name};pieceGroups.set(key,group);}
   }
   const cad=row.cadSeams;
   const seams=cad&&readCadTakeoffSeams(cad.seams,row.lengthIn!,row.widthIn!);
   if(cad&&(!seams||cad.sourceLengthIn!==row.lengthIn||cad.sourceWidthIn!==row.widthIn))return;
   pieces.push({...newTakeoffPiece(pieces.length+1),id:newId('takeoff'),name:row.name,
    lengthIn:row.lengthIn,widthIn:row.widthIn,count:row.count,...(layout?{quantityBasis:'per-unit' as const}:{}),...(group?{takeoffGroup:group}:{}),
    ...(cad&&seams?{cadSeams:{sourceLengthIn:cad.sourceLengthIn,sourceWidthIn:cad.sourceWidthIn,seams}}:{})});
  }
  const section:QuoteSection={id:newId('section'),title:layout?layoutAreaTitle(layout,area.areaName??'Unassigned'):
    area.label.trim().toLowerCase()==='general takeoffs'?'CAD takeoffs':area.label,
   customerVisible:true,customerDisplayMode:'detail',...(layout?{scope:{takeoffLayout:layout}}:{})};
  next=ensureSmartTakeoffLine(patchQuoteTakeoff({...next,sections:[...next.sections,section]},section.id,pieces),section.id);
 }
 return {quote:next,count:groups.length};
}
/** Layout quantity is applied ONCE to total-job counts. Validate the entire
 * layout before editing any Area. A nonintegral per-unit count cannot be
 * inferred safely (it may represent a one-off fixture or piece).
 * Manual charges, captured quantities and slab buying overrides stay fixed. */
export function changeLayoutQuantity(quote:Quote,layoutId:string,quantity:number):
 {quote:Quote}|{error:string}{
 return resizeLayoutQuantity(quote,layoutId,quantity);
}
function resizeLayoutQuantity(quote:Quote,layoutId:string,quantity:number,fromOccurrences=false):
 {quote:Quote}|{error:string}{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule'||!validLayoutQuantity(quantity))return {error:'Enter a whole layout quantity from 1 to 1,000 on an editable draft.'};
 const block=takeoffLayoutBlocks(quote.sections).find(b=>b.layout?.id===layoutId);
 if(!block?.layout||block.inconsistent)return {error:'The layout is missing or its saved details conflict. Review the Areas first.'};
 const old=block.layout.quantity;
 if(old===quantity)return {quote};
 if(block.layout.occurrences?.length&&!fromOccurrences)
  return {error:'Update building and floor assignments to change this layout’s total units.'};
 const resizedCount=({count,quantityBasis}:Pick<QuoteTakeoffPiece,'count'|'quantityBasis'>):number|undefined=>{
  if(!validLayoutQuantity(count))return undefined;
  if(quantityBasis==='per-job')return count;
  if(count%old!==0)return undefined;
  const resized=count/old*quantity;
  return validLayoutQuantity(resized)?resized:undefined;
 };
 const sinkCountsByArea=new Map<string,Map<string,number>>();
 for(const area of block.areas){
  if(!Array.isArray(area.scope?.takeoffPieces))return {error:'An Area uses manual measurements. Reconcile it before changing the layout quantity.'};
  for(const p of area.scope.takeoffPieces){
   if(resizedCount(p)===undefined)
    return {error:'Every piece must have a whole per-unit quantity and a total count between 1 and 1,000. Review '+area.title+'.'};
  }
  const counts=new Map<string,number>(),sinks=area.scope.takeoffSinks;
  for(const sink of sinks??[]){
   const count=resizedCount(sink);
   if(count===undefined||counts.has(sink.id))
    return {error:'Every sink must have a whole per-unit quantity and a total count between 1 and 1,000. Review '+area.title+' · '+(sink.name||'Sink')+'.'};
   counts.set(sink.id,count);
  }
  // Only managed quantity-rate charges can follow their sink. Do not infer
  // a charge for a legacy specification-only sink or repair ambiguous data
  // by silently replacing a selling price, line identity or inclusion choice.
  const linked=new Set<string>();
  const sinkById=new Map((sinks??[]).map(sink=>[sink.id,sink]));
  for(const line of quote.lines){
   if(line.sectionId!==area.id||!line.takeoffSinkId)continue;
   const sink=sinkById.get(line.takeoffSinkId);
   if(!sink||linked.has(sink.id)||line.pricingMode!=='quantity-rate'||line.quantity!==sink.count
    ||((!sink.includeInPricing||sink.excludedFromContract)&&line.includeInTotal))
    return {error:'A linked sink charge needs reconciliation before changing units. Review '+area.title+'.'};
   linked.add(sink.id);
  }
  if(sinks) sinkCountsByArea.set(area.id,counts);
 }
 let next=quote;
 for(const area of block.areas){
  next=patchQuoteTakeoff(next,area.id,area.scope!.takeoffPieces!.map(p=>({...p,count:resizedCount(p)!})));
 }
 // Changes are limited to quantities and layout metadata. In particular, do
 // not rerun catalog selection or create a missing legacy sink charge.
 next={...next,sections:next.sections.map(s=>{
  if(takeoffLayout(s)?.id!==layoutId)return s;
  const counts=sinkCountsByArea.get(s.id);
  const scope=counts?withTakeoffSinkCounts(s.scope,s.scope!.takeoffSinks!.map((sink:QuoteTakeoffSink)=>({...sink,count:counts.get(sink.id)!}))):s.scope;
  return {...s,scope:{...scope,takeoffLayout:{...block.layout!,quantity}}};
 }),lines:next.lines.map(line=>{
  const count=line.sectionId&&line.takeoffSinkId?sinkCountsByArea.get(line.sectionId)?.get(line.takeoffSinkId):undefined;
  return count===undefined?line:{...line,quantity:count};
 })};
 return {quote:block.areas.reduce((updated,area)=>syncFixtureChargeQuantities(updated,area.id),next)};
}
export function changeLayoutOccurrences(quote:Quote,layoutId:string,rows:readonly QuoteLayoutOccurrence[],variant:string):
 {quote:Quote}|{error:string}{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule')
  return {error:'This quote is no longer editable.'};
 const block=takeoffLayoutBlocks(quote.sections).find(item=>item.layout?.id===layoutId);
 if(!block?.layout||block.inconsistent)return {error:'Resolve the conflicting layout details first.'};
 const occurrences=rows.map(row=>({building:row.building.trim(),floor:row.floor.trim(),units:row.units}));
 const locations=new Set(occurrences.map(row=>JSON.stringify([row.building.toLowerCase(),row.floor.toLowerCase()])));
 if(occurrences.length>1000||locations.size!==occurrences.length||occurrences.some(row=>
  !row.building||row.building.length>100||!row.floor||row.floor.length>100||!validLayoutQuantity(row.units)))
  return {error:'Use distinct building and floor pairs with whole, positive unit counts.'};
 const label=variant.trim();
 if(label.length>100)return {error:'The variant label must be at most 100 characters.'};
 const quantity=occurrences.length?occurrences.reduce((total,row)=>total+row.units,0):block.layout.quantity;
 const resized=resizeLayoutQuantity(quote,layoutId,quantity,true);
 if('error' in resized)return resized;
 const layout:QuoteTakeoffLayout={...block.layout,quantity,
  variant:label||undefined,occurrences:occurrences.length?occurrences:undefined};
 if(resized.quote===quote&&layout.variant===block.layout.variant&&occurrenceKey(layout.occurrences)===occurrenceKey(block.layout.occurrences))return {quote};
 return {quote:{...resized.quote,sections:resized.quote.sections.map(area=>
  takeoffLayout(area)?.id===layoutId?{...area,scope:{...area.scope,takeoffLayout:layout}}:area)}};
}
export function appendLayoutArea(quote:Quote,layout:QuoteTakeoffLayout,areaName:string,newId:(kind:string)=>string=uid):Quote|undefined{
 if(!quoteIsCommerciallyEditable(quote)||quote.documentType==='pricing-schedule'||!validId(layout.id)||
  !validName(layout.name)||!validLayoutQuantity(layout.quantity)||!title(areaName))return;
 const block=takeoffLayoutBlocks(quote.sections).find(b=>b.layout?.id===layout.id);
 if(block?.inconsistent||block&&(!block.layout||block.layout.name!==layout.name||block.layout.quantity!==layout.quantity))return;
 const section:QuoteSection={id:newId('section'),title:layoutAreaTitle(layout,areaName),
  customerVisible:true,customerDisplayMode:'detail',scope:{takeoffLayout:block?.layout??layout,takeoffPieces:[]}};
 return {...quote,sections:[...quote.sections,section]};
}
