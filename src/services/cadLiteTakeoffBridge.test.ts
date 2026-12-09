import {describe,expect,it} from 'vitest';
import {parseCadTakeoffTransfer,TAKEOFF_SEAM_REQUEST,TAKEOFF_REQUEST,TAKEOFF_READY,isCadTakeoffReady,trustedCadSource} from './cadLiteTakeoffBridge';
import {cadLiteGroupSf} from './cadLiteTakeoffImport';
const id='a1234567-1234-1234-1234-123456789012';
const row=(count:number)=>({id:'piece-1',name:'Top',group:{id:'group-1',name:'Island'},kind:'rectangle',lengthIn:81.997,widthIn:25.5,count});
const payload=()=>({type:TAKEOFF_REQUEST,requestId:id,drawing:{name:'Drawing',savedEntryId:id,revision:2},
 layouts:[{id:'layout-1',name:'A1',quantity:48,areas:[{id:'area-1',name:'Kitchen',splashes:0,pieces:[row(48)]}]},
 {id:'layout-2',name:'B1',quantity:3,areas:[{id:'area-1',name:'Kitchen',splashes:1,pieces:[row(3)]}]}]});
describe('CAD native transfer receipt',()=>{
 it('maps all hierarchy fields and precise total counts, never CAD source linkage or prices',()=>{
  const p=parseCadTakeoffTransfer(payload());expect(p.revision).toBe(2);expect(p.unsupportedCount).toBe(0);
  expect(p.preview.groups.map(g=>[g.label,g.layout?.quantity,g.rows[0].count,g.rows[0].takeoffGroup?.name]))
   .toEqual([['A1 · Kitchen',48,48,'Island'],['B1 · Kitchen',3,3,'Island']]);
  expect(cadLiteGroupSf(p.preview.groups[0])).toBeCloseTo(81.997*25.5*48/144);
  expect(JSON.stringify(p.preview)).not.toContain(id);
 });
 it('rejects unknown fields, invalid counts, duplicates, and unsupported versions',()=>{
  for(const change of [
   (p:ReturnType<typeof payload>)=>Object.assign(p,{secret:'private'}),
   p=>Object.assign(p.drawing,{notes:'private'}),
   p=>{p.layouts[0].areas[0].pieces[0].count=1;},
   p=>{p.layouts[0].areas[0].pieces[0].lengthIn=0;},
   p=>{p.layouts.push(p.layouts[0]);},
   p=>{p.layouts[0].areas[0].pieces.push(p.layouts[0].areas[0].pieces[0]);},
   p=>{p.type='salesShop:cadTakeoffQuote:v1' as typeof TAKEOFF_REQUEST;},
  ] as Array<(p:ReturnType<typeof payload>)=>void>){
   const p=payload();change(p);expect(()=>parseCadTakeoffTransfer(p)).toThrow();
  }
 });
 it('explicitly blocks unsupported countertop groups and empty Areas',()=>{
  const p=payload();
  const mapped=parseCadTakeoffTransfer({...p,layouts:[{...p.layouts[0],areas:[
   {...p.layouts[0].areas[0],pieces:[{id:'piece-1',name:'Top',kind:'unsupported',reason:'seamed'}]},
   {id:'area-2',name:'Empty',pieces:[],splashes:0}]}]});
  expect(mapped.unsupportedCount).toBe(1);
  expect(mapped.preview.groups.every(g=>!!g.blocked)).toBe(true);
 });
 it('requires exact frame and origin, and a data-free ready message',()=>{
  const frame={} as Window;const event={source:frame,origin:'https://cadlitedev.salesshop.work'};
  expect(trustedCadSource(event,frame,event.origin)).toBe(true);
  expect(trustedCadSource({...event,source:{} as Window},frame,event.origin)).toBe(false);
  expect(trustedCadSource({...event,origin:event.origin+'.evil'},frame,event.origin)).toBe(false);
  const main='https://cad.salesshop.work';
  expect(trustedCadSource(event,frame,main)).toBe(false);
  expect(trustedCadSource({...event,origin:main},frame,main)).toBe(true);
  expect(isCadTakeoffReady({type:TAKEOFF_READY})).toBe(true);
  expect(isCadTakeoffReady({type:TAKEOFF_READY,raw:'private'})).toBe(false);
 });
});

describe('seam-aware transfer v3',()=>{
 const cut={kind:'cut',axis:'length',offsetIn:31.247};
 function withSeams(seams:unknown,type:string=TAKEOFF_SEAM_REQUEST){
  const p=payload();Object.assign(p.layouts[0].areas[0].pieces[0],{seams});
  return {...p,type};
 }
 it('maps only private seam metadata and leaves gross area and quantity unchanged',()=>{
  const group=parseCadTakeoffTransfer(withSeams([cut])).preview.groups[0];
  expect(group.rows[0].cadSeams).toEqual({sourceLengthIn:81.997,sourceWidthIn:25.5,seams:[cut]});
  expect(group.rows[0].count).toBe(48);
  expect(cadLiteGroupSf(group)).toBe(cadLiteGroupSf(parseCadTakeoffTransfer(payload()).preview.groups[0]));
 });
 it('rejects v2 extensions, invalid axes, boundary or nonfinite offsets, IDs and duplicates',()=>{
  expect(()=>parseCadTakeoffTransfer(withSeams([cut],TAKEOFF_REQUEST))).toThrow();
  for(const seams of [[],[cut,cut],[{...cut,id:'private'}],[{...cut,axis:'width'}],[{...cut,offsetIn:81.997}],[{...cut,offsetIn:0}],[{...cut,offsetIn:NaN}]]){
   expect(()=>parseCadTakeoffTransfer(withSeams(seams))).toThrow();
  }
 });
 it('limits accumulated seam data across all pieces',()=>{
  const seams=Array.from({length:600},(_,i)=>({...cut,offsetIn:i/10+.01}));
  const p=withSeams(seams);
  Object.assign(p.layouts[1].areas[0].pieces[0],{seams:seams.slice(0,401)});
  expect(()=>parseCadTakeoffTransfer(p)).toThrow();
 });
});
