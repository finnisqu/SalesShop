import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {PDFDocument,degrees} from 'pdf-lib';
import {parsePdfPages,pdfRegionPlacement,rasterSize,regionBetween,validRegion} from './pdfToolGeometry';
describe('PDF document tools',()=>{
 it('selects a 91 page packet and parses ordered ranges without duplicates',()=>{
  expect(parsePdfPages('all',91)).toEqual(Array.from({length:91},(_,i)=>i+1));
  expect(parsePdfPages('8, 1-3, 2, 91',91)).toEqual([8,1,2,3,91]);
  for(const bad of ['0','3-2','92','1,','1.5','3-1000000000'])expect(()=>parsePdfPages(bad,91)).toThrow();
 });
 it('clamps reverse selections and rejects tiny or invalid boxes',()=>{
  const r=regionBetween({x:.8,y:1.1},{x:-.1,y:.4});
  expect(r).toEqual({x:0,y:.4,width:.8,height:.6});
  expect(validRegion(r)).toBe(true);
  expect(validRegion({x:0,y:0,width:.0001,height:.2})).toBe(false);
  expect(validRegion({x:.9,y:.9,width:.2,height:.2})).toBe(false);
 });
 it('maps the same visible rectangle onto unrotated and clockwise rotated pages',()=>{
  const r={x:.25,y:.25,width:.5,height:.25};
  expect(pdfRegionPlacement(r,{width:800,height:400,convertToPdfPoint:(x,y)=>[x,400-y]}))
   .toEqual({x:200,y:200,width:400,height:100,angle:0});
  expect(pdfRegionPlacement(r,{width:400,height:800,convertToPdfPoint:(x,y)=>[y,x]}))
   .toEqual({x:400,y:100,width:200,height:200,angle:90});
 });
 it('enforces raster memory guard and expected print dimensions',()=>{
  expect(rasterSize(792,1224,200)).toEqual({width:2200,height:3400});
  expect(()=>rasterSize(2592,3456,300)).toThrow();
 });
 it('copies a 91-page vector packet without changing source page count, dimensions or rotation',async()=>{
  const input=await PDFDocument.create();
  for(let n=0;n<91;n++){const page=input.addPage(n%2?[612,792]:[792,1224]);
   if(n%3===0)page.setRotation(degrees(90));
   page.drawText('Drawing '+n,{x:36,y:36});}
  const source=await PDFDocument.load(await input.save());
  const out=await PDFDocument.create();
  const selected=parsePdfPages('91, 1-3',91).map(n=>n-1);
  (await out.copyPages(source,selected)).forEach(p=>out.addPage(p));
  const reopened=await PDFDocument.load(await out.save());
  expect(reopened.getPageCount()).toBe(4);
  selected.forEach((n,i)=>{
   expect(reopened.getPage(i).getSize()).toEqual(source.getPage(n).getSize());
   expect(reopened.getPage(i).getRotation().angle).toBe(source.getPage(n).getRotation().angle);
  });
  expect(source.getPageCount()).toBe(91);
 });
 it('keeps the PDF runtime lazy, with explicit reversible-mask warning',()=>{
  const files=readFileSync(new URL('../components/FilesWorkspace.tsx',import.meta.url),'utf8');
  const editor=readFileSync(new URL('../components/PdfDocumentTools.tsx',import.meta.url),'utf8');
  expect(files).toContain("lazy(()=>import('./PdfDocumentTools')");
  expect(editor).toContain('underlying logo, text and images remain recoverable');
  expect(editor).toContain('every page becomes a raster image');
  expect(editor).toContain('I checked the selected region');
 });
});
