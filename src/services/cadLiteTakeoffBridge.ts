import {MAX_CAD_SEAMS,readCadTakeoffSeams} from './cadTakeoffSeams';
import type {CadLiteTakeoffPreview,CadLiteTakeoffGroup,CadLiteTakeoffRow} from './cadLiteTakeoffImport';
import {isValidTakeoffPiece} from './quoteTakeoffsLite';

export const TAKEOFF_READY='salesShop:cadTakeoffHierarchy:ready:v2';
export const TAKEOFF_INIT='salesShop:cadTakeoffHierarchy:init:v2';
export const TAKEOFF_REQUEST='salesShop:cadTakeoffHierarchy:v2';
export const TAKEOFF_SEAM_INIT='salesShop:cadTakeoffHierarchy:init:v3';
export const TAKEOFF_SEAM_REQUEST='salesShop:cadTakeoffHierarchy:v3';
export const CAD_DEV_ORIGIN='https://cadlitedev.salesshop.work';
export const SALES_SHOP_ORIGINS=['https://app.salesshop.work','https://sales-staging.salesshop.work'] as const;
type Obj=Record<string,unknown>;
const record=(v:unknown):Obj|null=>v&&typeof v==='object'&&!Array.isArray(v)?v as Obj:null;
const keys=(v:Obj,expected:string[])=>Object.keys(v).length===expected.length&&expected.every(k=>Object.hasOwn(v,k));
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9-]{0,127}$/.test(v);
const validUuid=(v:unknown):v is string=>typeof v==='string'&&/^[\da-f-]{36}$/i.test(v);
const name=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=120&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v);
const count=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=1000;
const fail=():never=>{throw new Error('CAD Lite sent an invalid or unsupported takeoff request. Export and review the drawing instead.');};
export type CadTakeoffTransfer={requestId:string;preview:CadLiteTakeoffPreview;revision:number|null;unsupportedCount:number};
export function isCadTakeoffReady(data:unknown):boolean{
 const v=record(data);return !!v&&keys(v,['type'])&&v.type===TAKEOFF_READY;
}
export function trustedCadSource(event:Pick<MessageEvent,'source'|'origin'>,frame:Window|null):boolean{
 return !!frame&&event.source===frame&&event.origin===CAD_DEV_ORIGIN;
}
/** Strict allowlist of hierarchy fields. No raw CAD file, source ID, notes,
 * customer, images, auth or prices may enter the quote workflow. */
export function parseCadTakeoffTransfer(data:unknown):CadTakeoffTransfer{
 const v=record(data);
 if(!v||!keys(v,['type','requestId','drawing','layouts'])||(v.type!==TAKEOFF_REQUEST&&v.type!==TAKEOFF_SEAM_REQUEST)||!validUuid(v.requestId)||
  !Array.isArray(v.layouts)||!v.layouts.length||v.layouts.length>1000)return fail();
 const d=record(v.drawing);
 if(!d||!keys(d,['name','savedEntryId','revision'])||!name(d.name)||
   !(d.savedEntryId===null||validUuid(d.savedEntryId))||
   !(d.revision===null||d.savedEntryId!==null&&typeof d.revision==='number'&&Number.isSafeInteger(d.revision)&&d.revision>=0))return fail();
 const groups:CadLiteTakeoffGroup[]=[];
 const layoutIds=new Set<string>();
 let total=0,unsupportedCount=0,areaTotal=0,seamTotal=0;
 for(const lr of v.layouts){
  const l=record(lr);
  if(!l||!keys(l,['id','name','quantity','areas'])||!validId(l.id)||layoutIds.has(l.id)||!name(l.name)||!count(l.quantity)||
    !Array.isArray(l.areas)||l.areas.length>1000)return fail();
  layoutIds.add(l.id);
  const areaIds=new Set<string>(),pieceIds=new Set<string>(),groupNames=new Map<string,string>();
  if(!l.areas.length){
   if(++areaTotal>1000)return fail();
   groups.push({id:l.id+'-empty',label:l.name,rows:[],layout:{id:l.id,name:l.name,quantity:l.quantity},
    areaName:'Unassigned',splashes:0,warnings:[],blocked:'No countertop pieces in this layout.'});
  }
  for(const ar of l.areas){
   if(++areaTotal>1000)return fail();
   const a=record(ar);
   if(!a||!keys(a,['id','name','pieces','splashes'])||!validId(a.id)||areaIds.has(a.id)||!name(a.name)||
     !Array.isArray(a.pieces)||typeof a.splashes!=='number'||!Number.isInteger(a.splashes)||a.splashes<0)return fail();
   areaIds.add(a.id);
   total+=a.pieces.length+a.splashes;
   if(total>1000)return fail();
   const g:CadLiteTakeoffGroup={id:l.id+':'+a.id,label:l.name+' · '+a.name,rows:[],splashes:a.splashes,
    layout:{id:l.id,name:l.name,quantity:l.quantity},areaName:a.name,warnings:[]};
   for(const pr of a.pieces){
    const p=record(pr);
    if(!p||!validId(p.id)||pieceIds.has(p.id)||!name(p.name))return fail();
    pieceIds.add(p.id);
    const extra=Object.hasOwn(p,'group')?['group']:[];
    let group:CadLiteTakeoffRow['takeoffGroup'];
    if(extra.length){
     const pg=record(p.group);
     if(!pg||!keys(pg,['id','name'])||!validId(pg.id)||!name(pg.name)||
       groupNames.has(pg.id)&&groupNames.get(pg.id)!==pg.name)return fail();
     groupNames.set(pg.id,pg.name);group={id:pg.id,name:pg.name};
    }
    if(p.kind==='unsupported'){
     if(!keys(p,['id','name','kind','reason',...extra])||
       typeof p.reason!=='string'||!['seamed','non-rectangle','unknown-geometry'].includes(p.reason))return fail();
     unsupportedCount++;
     g.blocked='Unsupported countertop geometry: '+String(p.reason)+'. Review this drawing manually.';
     continue;
    }
    const hasSeams=v.type===TAKEOFF_SEAM_REQUEST&&Object.hasOwn(p,'seams');
    if(p.kind!=='rectangle'||!keys(p,['id','name','kind','lengthIn','widthIn','count',...extra,...(hasSeams?['seams']:[])])||
      typeof p.lengthIn!=='number'||typeof p.widthIn!=='number'||p.count!==l.quantity)return fail();
    const row:CadLiteTakeoffRow={name:p.name,lengthIn:p.lengthIn,widthIn:p.widthIn,count:l.quantity,...(group?{takeoffGroup:group}:{})};
    if(!isValidTakeoffPiece({...row,id:''}))return fail();
    if(hasSeams){
     const seams=readCadTakeoffSeams(p.seams,p.lengthIn,p.widthIn);
     if(!seams||(seamTotal+=seams.length)>MAX_CAD_SEAMS)return fail();
     row.cadSeams={sourceLengthIn:p.lengthIn,sourceWidthIn:p.widthIn,seams};
    }
    g.rows.push(row);
   }
   if(!g.rows.length&&!g.blocked)g.blocked='No countertop pieces in this area.';
   groups.push(g);
  }
 }
 if(!groups.length||!groups.some(g=>g.rows.length)&&!unsupportedCount)return fail();
 return {requestId:v.requestId,preview:{source:'app',projectName:d.name,groups},revision:d.revision as number|null,unsupportedCount};
}
