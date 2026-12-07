import type {QuoteTakeoffPiece,QuoteTakeoffLayout,QuoteTakeoffGroup} from '../types/quote';
import {isValidTakeoffPiece,takeoffPieceSf} from './quoteTakeoffsLite';
import type {TeamRole} from './teamAccess';
import {canEditTeamArea,type TeamDepartment} from './teamDepartments';

export type CadLiteTakeoffRow=Pick<QuoteTakeoffPiece,'name'|'lengthIn'|'widthIn'|'count'|'takeoffGroup'|'cadSeams'>;
export type CadLiteTakeoffGroup={
 id:string;label:string;rows:CadLiteTakeoffRow[];splashes:number;
 /** Per-file identities, remapped to quote-local identities on import. */
 layout?:QuoteTakeoffLayout;areaName?:string;
 warnings:string[];blocked?:string;
};
export type CadLiteTakeoffPreview={
 source:'takeoffs'|'classic'|'app';projectName:string;groups:CadLiteTakeoffGroup[];
};
export const CAD_LITE_MAX_FILE_BYTES=25*1024*1024;
const MAX_PIECES=1000;

function record(value:unknown):Record<string,unknown>|null{
 return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
}
function name(value:unknown,fallback:string):string{
 return typeof value==='string'&&value.trim()?value.trim().slice(0,300):fallback;
}
function parse(text:string){
 // Limit CPU/memory on large local files and pasted exports; never upload raw CAD data.
 if(text.length>CAD_LITE_MAX_FILE_BYTES)throw new Error('Choose a CAD Lite JSON export under 25 MB.');
 try{return record(JSON.parse(text));}
 catch{throw new Error('Choose a valid CAD Lite JSON export.');}
}
function checkedRow(value:unknown,index:number):CadLiteTakeoffRow{
 const row=record(value);
 if(typeof row?.name==='string'&&row.name.trim()&&typeof row.lengthIn==='number'&&
    typeof row.widthIn==='number'&&typeof row.count==='number'){
  const piece={name:name(row.name,'Piece '+(index+1)),lengthIn:row.lengthIn,widthIn:row.widthIn,count:row.count};
  if(isValidTakeoffPiece({...piece,id:''}))return piece;
 }
 throw new Error('Piece '+(index+1)+' has an invalid name, quantity, or dimensions.');
}
function dedicatedTakeoffs(payload:Record<string,unknown>):CadLiteTakeoffPreview{
 if(payload.version!==1||!Array.isArray(payload.pieces)||!payload.pieces.length||payload.pieces.length>MAX_PIECES)
  throw new Error('Choose a CAD Lite takeoff export with version 1 and 1–1,000 pieces.');
 const label=name(payload.layout,'Takeoffs');
 return {source:'takeoffs',projectName:name(payload.projectName,label),groups:[{
  id:'export',label,rows:payload.pieces.map(checkedRow),splashes:0,warnings:[],
 }]};
}
export function cadLiteGroupSf(group:CadLiteTakeoffGroup):number{
 return group.rows.reduce((total,row)=>total+takeoffPieceSf({...row,id:''}),0);
}
function isSplash(piece:Record<string,unknown>):boolean{
 return piece.pieceType==='backsplash'||(Array.isArray(piece.tags)&&piece.tags.includes('backsplash'))||
  record(piece.attachment)?.kind==='backsplash';
}
function hasRoundedCorners(piece:Record<string,unknown>):boolean{
 return Object.values(record(piece.cornerRadii)??{}).some(value=>typeof value==='number'&&value>0)||
  ['rTL','rTR','rBR','rBL'].some(key=>piece[key]===true);
}
// The CAD App's canonical schema has project.meta and project.layouts;
// Classic's Project JSON has top-level layouts and ui. Both use physical
// Piece.w/h (inches), NOT the rotated drawing bounds or SLAB placements.
export function previewCadLiteTakeoffs(text:string):CadLiteTakeoffPreview{
 const payload=parse(text);
 if(payload?.format==='cad-lite-takeoffs')return dedicatedTakeoffs(payload);
 const project=record(payload?.project);
 const canonical=payload?.schemaVersion===1&&typeof payload.appVersion==='string'&&
  !!record(payload.editor)&&!!record(project?.meta)&&Array.isArray(project?.layouts);
 const classic=payload?.schemaVersion===undefined&&!!project&&!!record(payload?.ui)&&
  Array.isArray(payload?.layouts);
 if(!canonical&&!classic)throw new Error('Unsupported CAD Lite file. Choose Export → Project JSON or a version 1 takeoff export.');
 const layouts=(canonical?project?.layouts:payload?.layouts) as unknown[];
 if(!layouts.length||layouts.length>MAX_PIECES)throw new Error('The CAD project must contain 1–1,000 layouts.');
 let pieceCount=0;
 const groups:CadLiteTakeoffGroup[]=[];
 for(const [layoutIndex,value] of layouts.entries()){
  const layout=record(value);
  if(!layout||!Array.isArray(layout.pieces))throw new Error('Layout '+(layoutIndex+1)+' is invalid.');
  pieceCount+=layout.pieces.length;
  if(pieceCount>MAX_PIECES)throw new Error('This CAD project exceeds 1,000 pieces. Export smaller takeoffs instead.');
  const layoutName=name(layout.name,'Layout '+(layoutIndex+1)).slice(0,150);
  const quantity=layout.quantity===undefined?1:layout.quantity;
  const validQty=typeof quantity==='number'&&Number.isInteger(quantity)&&quantity>=1&&quantity<=1000;
  const areaNames=new Map<string,string>();
  if(Array.isArray(layout.areas))for(const areaValue of layout.areas){
   const area=record(areaValue);
   if(typeof area?.id==='string')areaNames.set(area.id,name(area.name,'Area').slice(0,147));
  }
  const byArea=new Map<string,CadLiteTakeoffGroup>();
  const groupsById=new Map<string,QuoteTakeoffGroup>();
  const pieceIds=new Set<string>();
  for(const [index,pieceValue] of layout.pieces.entries()){
   const piece=record(pieceValue);
   if(!piece||typeof piece.id!=='string'||!piece.id||pieceIds.has(piece.id))
    throw new Error('Layout '+layoutName+' has a missing or duplicate piece identity.');
   pieceIds.add(piece.id);
   const areaKey=typeof piece.areaId==='string'&&areaNames.has(piece.areaId)?piece.areaId:'';
   let group=byArea.get(areaKey);
   if(!group){
    const label=areaKey?layoutName+' · '+areaNames.get(areaKey):layoutName+(areaNames.size?' · Unassigned':'');
    group={id:layoutIndex+'-'+byArea.size,label,rows:[],splashes:0,warnings:[],
     layout:{id:'layout-'+layoutIndex,name:layoutName,quantity:validQty?quantity:1},
     areaName:areaKey?areaNames.get(areaKey):'Unassigned'};
    byArea.set(areaKey,group);
   }
   if(!validQty)group.blocked='Layout quantity must be a whole number from 1 to 1,000.';
   if(isSplash(piece)){group.splashes++;continue;}
   // Physical curves may extend beyond the base rectangle. Don't quietly
   // convert them into rectangular quote rows or omit them from group totals.
   if(piece.outlineV1!=null||record(layout.extra)?.curvedGeometryV1!=null){
    group.blocked='This area contains custom curved geometry; measure it manually in SalesShop.';
    continue;
   }
   if(piece.pieceType!==undefined&&piece.pieceType!==null&&piece.pieceType!==''&&piece.pieceType!=='countertop'){
    group.blocked='This area contains an unsupported piece type; review its takeoffs manually.';
    continue;
   }
   const warn=(message:string)=>{if(!group!.warnings.includes(message))group!.warnings.push(message);};
   if(hasRoundedCorners(piece))warn('Rounded corners use the gross rectangle; no corner area is subtracted.');
   if((Array.isArray(piece.sinks)&&piece.sinks.length)||(Array.isArray(piece.cutouts)&&piece.cutouts.length))
    warn('Sink and cutout charges are not imported.');
   if((Array.isArray(piece.assemblyLinks)&&piece.assemblyLinks.length)||(Array.isArray(piece.pieceSeams)&&piece.pieceSeams.length))
    warn('Fabrication seams are not imported; verify any split pieces.');
   try{
    const row=checkedRow({name:name(piece.name,'Piece '+(index+1)),lengthIn:piece.w,widthIn:piece.h,count:quantity},index);
    // Group names are stored on native pieces in both Classic and App.
    // Group identity is based on the source ID, never on the display name.
    if(typeof piece.pieceGroupId==='string'&&piece.pieceGroupId.trim()){
     let pieceGroup=groupsById.get(piece.pieceGroupId);
     if(!pieceGroup){
      pieceGroup={id:'group-'+layoutIndex+'-'+groupsById.size,
       name:name(piece.pieceGroupName,'Group '+(groupsById.size+1))};
      groupsById.set(piece.pieceGroupId,pieceGroup);
     }
     row.takeoffGroup=pieceGroup;
    }
    group.rows.push(row);
   }catch{group.blocked='One or more pieces have missing or invalid dimensions or quantity.';}
  }
  for(const [areaId,areaName] of areaNames){
   if(!byArea.has(areaId))byArea.set(areaId,{id:layoutIndex+'-'+byArea.size,label:layoutName+' · '+areaName,
    rows:[],splashes:0,warnings:[],layout:{id:'layout-'+layoutIndex,name:layoutName,quantity:validQty?quantity:1},areaName,
    blocked:'No countertop pieces in this area.'});
  }
  if(!byArea.size)byArea.set('',{id:layoutIndex+'-0',label:layoutName,rows:[],splashes:0,warnings:[],
   layout:{id:'layout-'+layoutIndex,name:layoutName,quantity:validQty?quantity:1},areaName:'Unassigned',blocked:'No countertop pieces in this layout.'});
  for(const group of byArea.values()){
   if(!group.rows.length&&!group.blocked)group.blocked='No countertop pieces in this area.';
   groups.push(group);
  }
 }
 if(!groups.length)throw new Error('This CAD project has no pieces to review.');
 return {source:canonical?'app':'classic',projectName:name((canonical?record(project?.meta):project)?.name,'CAD Lite project'),groups};
}

// Keep the dedicated export parser available for older clients and tests.
export function parseCadLiteTakeoffs(text:string):CadLiteTakeoffRow[]{
 const payload=parse(text);
 if(payload?.format!=='cad-lite-takeoffs')throw new Error('Choose a CAD Lite version 1 takeoff export.');
 return dedicatedTakeoffs(payload).groups[0].rows;
}

export function countMatchingCadLiteRows(rows:CadLiteTakeoffRow[],existing:QuoteTakeoffPiece[]):number{
 return rows.filter(row=>existing.some(piece=>piece.name===row.name&&piece.lengthIn===row.lengthIn&&
  piece.widthIn===row.widthIn&&piece.count===row.count)).length;
}

/** Local UI scope check only. Existing cloud authorization and quote policies
 * remain authoritative. A dialog may outlive a role or workspace transition,
 * so scope identity is captured on open and checked again on commit/undo. */
export function cadTakeoffEditScope(context:{
 mode:'local'|'cloud';ready:boolean;userId?:string|null;organizationId?:string|null;
 ownerUserId?:string|null;teamRole:TeamRole|null;teamDepartment:TeamDepartment;rolePreview?:boolean;
}):string|null{
 if(context.rolePreview)return null;
 if(context.mode==='local')return 'local';
 if(!context.ready||!context.organizationId||!context.userId||context.userId!==context.ownerUserId||
    !canEditTeamArea(context.teamRole,context.teamDepartment,'quotes'))return null;
 return JSON.stringify([context.organizationId,context.userId]);
}
