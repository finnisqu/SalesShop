import {describe,expect,it} from 'vitest';
import type {QuoteTakeoffPiece} from '../types/quote';
import classicProjectExport from './fixtures/cad-lite-classic-v159-project.json';
import {parseCadLiteTakeoffs} from './cadLiteTakeoffImport';

const row={name:'Island / Top',lengthIn:81.997,widthIn:25.5,count:3};
const payload={format:'cad-lite-takeoffs',version:1,layout:'Kitchen',pieces:[row]};

describe('CAD Lite takeoff import',()=>{
 it('keeps measured inches and quantities, dropping unknown pricing and identity fields',()=>{
  expect(parseCadLiteTakeoffs(JSON.stringify({...payload,pieces:[{...row,id:'existing',price:42}]}))).toEqual([row]);
 });
 it('rejects the whole file if any dimension or quantity is invalid',()=>{
  expect(()=>parseCadLiteTakeoffs(JSON.stringify({...payload,pieces:[row,{...row,count:0}]})))
   .toThrow('Piece 2');
 });
 it('rejects unsupported versions and malformed JSON',()=>{
  expect(()=>parseCadLiteTakeoffs(JSON.stringify({...payload,version:2}))).toThrow();
  expect(()=>parseCadLiteTakeoffs('{')).toThrow();
 });
});

import {cadLiteGroupSf,cadTakeoffEditScope,countMatchingCadLiteRows,previewCadLiteTakeoffs} from './cadLiteTakeoffImport';
const pieces=[
 {id:'p1',name:'Island',areaId:'kitchen',w:81.997,h:25.5,rotation:90,
  slabPlacement:{x:9,y:12,rotation:45},sinks:[{id:'s1'}],price:999,cornerRadii:{tl:1}},
 {id:'p2',name:'Vanity',areaId:'bath',w:48,h:22,rotation:30,pieceType:'countertop'},
 {id:'splash',name:'Back splash',areaId:'kitchen',w:81.997,h:4,pieceType:'backsplash'},
];
const layout={id:'layout1',name:'Unit A',quantity:3,
 areas:[{id:'kitchen',name:'Kitchen'},{id:'bath',name:'Bathroom'}],pieces};
const classic={project:{name:'Apartment building',notes:'private notes'},layouts:[layout],ui:{workspace:'slab'}};
const app={schemaVersion:1,appVersion:'1.6.0',project:{meta:{name:'Apartment building'},layouts:[layout]},editor:{workspace:'slab'}};

describe('CAD Lite native project review',()=>{
 it('reads a real Project JSON downloaded by frozen Classic v1.5.99',()=>{
  const result=previewCadLiteTakeoffs(JSON.stringify(classicProjectExport));
  expect(result.projectName).toBe('Classic export QC');
  expect(result.groups).toHaveLength(1);
  expect(result.groups[0].label).toBe('Layout 1 · Area 1');
  expect(result.groups[0].rows).toEqual([{name:'Piece 1',lengthIn:40,widthIn:25.5,count:1}]);
  expect(cadLiteGroupSf(result.groups[0])).toBeCloseTo(40*25.5/144,10);
 });
 it.each([['Classic',classic,'classic'],['App',app,'app']] as const)(
  'reads %s native project JSON, groups by layout/area and preserves physical inches',(_label,payload,source)=>{
   const result=previewCadLiteTakeoffs(JSON.stringify(payload));
   expect(result.source).toBe(source);
   expect(result.projectName).toBe('Apartment building');
   expect(result.groups.map(g=>g.label)).toEqual(['Unit A · Kitchen','Unit A · Bathroom']);
   expect(result.groups[0].rows).toEqual([{name:'Island',lengthIn:81.997,widthIn:25.5,count:3}]);
   expect(result.groups[0].splashes).toBe(1);
   expect(result.groups[0].warnings.join(' ')).toContain('Sink and cutout charges are not imported');
   expect(result.groups[0].warnings.join(' ')).toContain('Rounded corners');
   expect(cadLiteGroupSf(result.groups[0])).toBeCloseTo(81.997*25.5*3/144,10);
   expect(result.groups[1].rows).toEqual([{name:'Vanity',lengthIn:48,widthIn:22,count:3}]);
   expect(JSON.stringify(result)).not.toContain('private notes');
   expect(JSON.stringify(result)).not.toContain('999');
  });
 it('accepts the explicit takeoff-only export',()=>{
  const result=previewCadLiteTakeoffs(JSON.stringify(payload));
  expect(result.source).toBe('takeoffs');
  expect(result.groups[0].rows).toEqual([row]);
 });
 it('blocks an entire group containing unsupported custom geometry rather than silently undercounting',()=>{
  const result=previewCadLiteTakeoffs(JSON.stringify({...app,project:{...app.project,layouts:[
   {...layout,pieces:[...pieces,{id:'curved',name:'Custom',areaId:'kitchen',w:60,h:24,outlineV1:{version:1}}]},
  ]}}));
  expect(result.groups[0].blocked).toContain('curved geometry');
  expect(result.groups[1].blocked).toBeUndefined();
 });
 it('blocks unsupported quantities, invalid dimensions and unknown piece types',()=>{
  const oversized=previewCadLiteTakeoffs(JSON.stringify({...classic,layouts:[{...layout,quantity:1001}]}));
  expect(oversized.groups.every(g=>g.blocked)).toBe(true);
  const invalid=previewCadLiteTakeoffs(JSON.stringify({...classic,layouts:[{...layout,pieces:[
   {...pieces[0],w:-1},pieces[1],{...pieces[2],pieceType:'filler'},
  ]}]}));
  expect(invalid.groups[0].blocked).toBeTruthy();
  expect(invalid.groups[1].blocked).toBeUndefined();
 });
 it('rejects unknown schemas, excessive payloads and duplicate piece identities',()=>{
  expect(()=>previewCadLiteTakeoffs(JSON.stringify({...app,schemaVersion:2}))).toThrow('Unsupported');
  expect(()=>previewCadLiteTakeoffs(JSON.stringify({project:{name:'not CAD'},layouts:[]}))).toThrow('Unsupported');
  expect(()=>previewCadLiteTakeoffs(JSON.stringify({...classic,layouts:[{...layout,pieces:[pieces[0],pieces[0]]}]}))).toThrow('duplicate');
  expect(()=>previewCadLiteTakeoffs(JSON.stringify({...payload,pieces:Array(1001).fill(row)}))).toThrow('1–1,000');
 });
 it('detects exact matches in current quote rows without altering the data',()=>{
  const existing:QuoteTakeoffPiece[]=[{...row,id:'one',edgeProfile:'Miter'},{...row,id:'two',lengthIn:42}];
  expect(countMatchingCadLiteRows([row,{...row,count:1}],existing)).toBe(1);
  expect(existing[0].edgeProfile).toBe('Miter');
 });
});

describe('CAD import UI scope',()=>{
 const cloud={mode:'cloud' as const,ready:true,userId:'user-a',ownerUserId:'user-a',organizationId:'company-a',
  teamRole:'member' as const,teamDepartment:'estimator' as const};
 it('matches existing own-quote and team department access; preview does not grant write authority',()=>{
  expect(cadTakeoffEditScope(cloud)).toBe(JSON.stringify(['company-a','user-a']));
  expect(cadTakeoffEditScope({...cloud,ownerUserId:'user-b'})).toBeNull();
  expect(cadTakeoffEditScope({...cloud,teamRole:'viewer'})).toBeNull();
  expect(cadTakeoffEditScope({...cloud,teamDepartment:'purchasing'})).toBeNull();
  expect(cadTakeoffEditScope({...cloud,teamRole:'owner',rolePreview:true})).toBeNull();
  expect(cadTakeoffEditScope({...cloud,ready:false})).toBeNull();
  expect(cadTakeoffEditScope({...cloud,mode:'local'})).toBe('local');
  expect(cadTakeoffEditScope({...cloud,organizationId:'company-b'})).not.toBe(cadTakeoffEditScope(cloud));
 });
});

describe('Native hierarchy omissions are explicit',()=>{
 it('reports an empty layout and unmeasured Area instead of silently dropping either',()=>{
  const preview=previewCadLiteTakeoffs(JSON.stringify({...classic,layouts:[
   {...layout,areas:[...layout.areas,{id:'empty',name:'Empty Area'}]},
   {id:'other',name:'Empty Layout',quantity:2,areas:[],pieces:[]},
  ]}));
  expect(preview.groups.filter(g=>g.blocked).map(g=>g.label)).toEqual(['Unit A · Empty Area','Empty Layout']);
 });
});
