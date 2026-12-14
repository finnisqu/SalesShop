import {describe,expect,it} from 'vitest';
import {PDFDocument,degrees} from 'pdf-lib';
import {initialPacket,editPacket,movePacketPage,packetPositions,visualFrame,cropPageBox,parsePreset,validatePreset,DEFAULT_PRESET} from './pdfPacketPlan';
import {buildPdfPacket} from './pdfPacketExport';

describe('PDF packet planner',()=>{
 it('supports 91 sheets, ordered moves, batch rotations, duplication and deletion',()=>{
  const p=initialPacket(91);
  const moved=movePacketPage(p,90,0);
  expect(moved.slice(0,3).map(x=>x.source)).toEqual([91,1,2]);
  const rotated=editPacket(moved,packetPositions('1, 3-4',91),'right');
  expect(rotated.filter(x=>x.turns===1).map(x=>x.source)).toEqual([91,2,3]);
  const duplicated=editPacket(rotated,[0,2],'duplicate');
  expect(duplicated).toHaveLength(93);
  expect(new Set(duplicated.map(p=>p.id)).size).toBe(93);
  expect(duplicated.slice(0,2).map(p=>p.source)).toEqual([91,91]);
  expect(editPacket(duplicated,[0,1],'delete')).toHaveLength(91);
  expect(p[90].source).toBe(91);
  expect(p[90].turns).toBe(0);
 });
 it('rejects invalid page plans, removing every sheet, and excessive duplicates',()=>{
  expect(()=>initialPacket(1001)).toThrow();
  expect(()=>movePacketPage(initialPacket(2),0,2)).toThrow();
  expect(()=>editPacket(initialPacket(1),[0],'delete')).toThrow();
  expect(()=>editPacket(initialPacket(1000),[0],'duplicate')).toThrow();
  expect(()=>packetPositions('92',91)).toThrow();
 });
 it('maps visual corners for each rotation and handles nonzero crop origin',()=>{
  const b={x:10,y:20,width:200,height:100};
  expect(visualFrame(b,0).point(0,0)).toEqual([10,120]);
  expect(visualFrame(b,90).point(0,0)).toEqual([10,20]);
  expect(visualFrame(b,180).point(0,0)).toEqual([210,20]);
  expect(visualFrame(b,270).point(0,0)).toEqual([210,120]);
  expect(cropPageBox(b,90,{top:10,right:20,bottom:30,left:0})).toEqual({x:30,y:20,width:120,height:80});
  expect(()=>cropPageBox(b,0,{top:45,right:0,bottom:45,left:0})).toThrow();
 });
 it('round trips portable presets and rejects malformed or unsafe values',()=>{
  const p={...DEFAULT_PRESET,mask:{x:.7,y:.8,width:.2,height:.1},stamp:'FOR REVIEW',numberPages:true};
  expect(parsePreset(JSON.stringify(p))).toEqual(p);
  expect(()=>validatePreset({...p,version:2})).toThrow();
  expect(()=>validatePreset({...p,mask:{x:.95,y:0,width:.2,height:.1}})).toThrow();
  expect(()=>validatePreset({...p,stampOpacity:NaN})).toThrow();
  expect(()=>validatePreset({...p,stamp:'Invalid \u0000 label'})).toThrow();
  expect(()=>parsePreset(' '.repeat(20001))).toThrow();
 });
});
describe('PDF packet export',()=>{
 it('exports a cover, reorders pages, rotates and crops independently copied duplicates',async()=>{
  const input=await PDFDocument.create();
  const p=input.addPage([400,200]);p.drawText('FIRST',{x:80,y:80});
  const q=input.addPage([300,500]);q.setRotation(degrees(90));q.drawText('SECOND',{x:40,y:40});
  const bytes=await input.save();
  const progress:number[]=[];
  const result=await buildPdfPacket({
   source:bytes,pages:[{id:2,source:2,turns:0},{id:1,source:1,turns:1},{id:3,source:1,turns:0}],
   preset:{...DEFAULT_PRESET,cover:true,stamp:'FOR REVIEW',numberPages:true,
    crop:{top:10,right:0,bottom:0,left:0},mask:{x:.8,y:.8,width:.1,height:.1}},
   project:'Heritage',revision:'03',preparedBy:'World Stone',signal:new AbortController().signal,
   progress:n=>progress.push(n),
  });
  const out=await PDFDocument.load(result),original=await PDFDocument.load(bytes);
  expect(out.getPageCount()).toBe(4);
  expect(out.getPage(0).getSize()).toEqual({width:612,height:792});
  expect(out.getPage(1).getSize()).toEqual({width:300,height:500});
  expect(out.getPage(1).getRotation().angle).toBe(90);
  expect(out.getPage(2).getRotation().angle).toBe(90);
  expect(out.getPage(3).getRotation().angle).toBe(0);
  expect(out.getPage(2).getCropBox()).toEqual({x:40,y:0,width:360,height:200});
  expect(out.getPage(3).getCropBox()).toEqual({x:0,y:0,width:400,height:180});
  expect(original.getPageCount()).toBe(2);
  expect(original.getPage(0).getCropBox()).toEqual({x:0,y:0,width:400,height:200});
  expect(progress).toEqual([0,1,2,3]);
 });
 it('rejects cancelled exports before parsing source',async()=>{
  const c=new AbortController();c.abort();
  await expect(buildPdfPacket({source:new Uint8Array(),pages:initialPacket(1),preset:DEFAULT_PRESET,
   project:'',revision:'',preparedBy:'',signal:c.signal,progress:()=>{}})).rejects.toThrow('cancelled');
 });
});
