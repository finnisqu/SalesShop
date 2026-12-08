import {isMultifamilyBillingLine,multifamilyBillingNeedsRefresh,planMultifamilyBilling} from './quoteMultifamilyBilling';
import {assertQuoteHasNoPricingBlockers} from './quoteDraftAudit';
import {describe,it,expect,vi} from 'vitest';
import type {Quote,QuoteSection,QuoteTakeoffSink,QuoteLine} from '../types/quote';
import {quoteLinesTotal,quoteTotal} from '../types/quote';
import {useQuoteStore} from '../store/quoteStore';
import {useAuthStore} from '../store/authStore';
import {localQuoteRepository} from '../data/quoteRepository';
import {withPriceRounding,reconcilePriceRounding} from './quotePriceRounding';
import {previewCadLiteTakeoffs} from './cadLiteTakeoffImport';
import {appendCadHierarchy,appendLayoutArea,changeLayoutOccurrences,changeLayoutQuantity,countExistingCadAreas,takeoffLayoutBlocks,takeoffPieceBlocks} from './quoteTakeoffHierarchy';
import {multifamilyRollup} from './quoteMultifamilyRollup';
import {applyAreaScopeQuantity} from './quoteAreaScope';
import {applyQuoteScopeRowBatch} from './quoteScopeRowBatch';
import {createQuoteRevisionSnapshot} from './quoteIntegrity';
import {customerReceiptLines,customerReceiptSections} from './quoteCustomerReceipt';
import {copyQuoteAreasFromSource} from './quoteAreaDuplicate';
import {takeoffPieceSf,newTakeoffPiece,patchQuoteTakeoffSinks,syncManagedSinkLineEdit} from './quoteTakeoffsLite';

const timestamp='2026-12-07T12:00:00Z';
const blank=():Quote=>({id:'quote',status:'Draft',documentType:'quote',sections:[],lines:[],history:[],
 revision:0,quoteNumber:'DRAFT',originalQuoteDate:'2026-12-07',quoteDate:'2026-12-07',title:'Apartment',
 customerColumns:{quantity:true,rate:true,lineAmount:true},customerNotes:'',internalNotes:'',createdAt:timestamp,updatedAt:timestamp});
const cad={project:{name:'Apartment'},ui:{},layouts:[
 {id:'a',name:'A1',quantity:48,areas:[{id:'k',name:'Kitchen'},{id:'b',name:'Bath'}],pieces:[
  {id:'p1',name:'Main 1',areaId:'k',pieceGroupId:'g',pieceGroupName:'Main',w:60,h:24,secret:'no'},
  {id:'p2',name:'Main 2',areaId:'k',pieceGroupId:'g',pieceGroupName:'Main',w:60,h:24},
  {id:'p3',name:'Island',areaId:'k',pieceGroupId:'i',pieceGroupName:'Island',w:36,h:24},
  {id:'p4',name:'Vanity',areaId:'b',w:60,h:24},
 ]},
 {id:'b',name:'B1',quantity:36,areas:[{id:'k',name:'Kitchen'}],pieces:[
  {id:'p1',name:'Main 1',areaId:'k',pieceGroupId:'g',pieceGroupName:'Main',w:60,h:24}
 ]},
]};
function imported(){
 const source=previewCadLiteTakeoffs(JSON.stringify(cad));
 return appendCadHierarchy(blank(),source.groups,false)!.quote;
}
const rateAll=(q:Quote)=>({...q,lines:q.lines.map(l=>({...l,rate:50}))});
describe('CAD hierarchy and layout quantity',()=>{
 it('preserves distinct Layout and Group identities in Classic and canonical App exports',()=>{
  for(const source of [cad,{schemaVersion:1,appVersion:'1.6.0',project:{meta:cad.project,layouts:cad.layouts},editor:{}}]){
   const preview=previewCadLiteTakeoffs(JSON.stringify(source));
   expect(preview.groups.map(g=>g.label)).toEqual(['A1 · Kitchen','A1 · Bath','B1 · Kitchen']);
   expect(preview.groups[0].layout).toMatchObject({quantity:48,name:'A1'});
   expect(preview.groups[0].layout?.id).toBe(preview.groups[1].layout?.id);
   expect(preview.groups[2].layout?.id).not.toBe(preview.groups[0].layout?.id);
   expect(preview.groups[0].rows[0].takeoffGroup?.id).toBe(preview.groups[0].rows[1].takeoffGroup?.id);
   expect(preview.groups[0].rows[2].takeoffGroup?.id).not.toBe(preview.groups[0].rows[0].takeoffGroup?.id);
   expect(preview.groups[2].rows[0].takeoffGroup?.id).not.toBe(preview.groups[0].rows[0].takeoffGroup?.id);
   expect(preview.groups[1].rows[0].takeoffGroup).toBeUndefined();
   expect(JSON.stringify(preview)).not.toContain('secret');
  }
 });
 it('creates actual quote Areas and new local IDs for one layout, without modifying prior areas',()=>{
  const old:QuoteSection={id:'legacy',title:'Lobby',customerVisible:true,scope:{countertopSf:200}};
  const source={...blank(),sections:[old]};
  const result=appendCadHierarchy(source,previewCadLiteTakeoffs(JSON.stringify(cad)).groups,false)!;
  expect(result.count).toBe(3);
  expect(result.quote.sections[0]).toBe(old);
  expect(source.sections).toHaveLength(1);
  const blocks=takeoffLayoutBlocks(result.quote.sections);
  expect(blocks.map(b=>[b.layout?.name,b.layout?.quantity,b.areas.length])).toEqual([
   [undefined,undefined,1],['A1',48,2],['B1',36,1],
  ]);
  const kitchen=blocks[1].areas[0],pieces=kitchen.scope!.takeoffPieces!;
  expect(takeoffPieceBlocks(pieces).map(b=>[b.group?.name,b.pieces.length])).toEqual([['Main',2],['Island',1]]);
  expect(pieces.map(p=>p.count)).toEqual([48,48,48]);
  expect(kitchen.scope?.countertopSf).toBe(1248); // (10 + 10 + 6) × 48
  expect(result.quote.lines).toHaveLength(3);
  expect(result.quote.lines.every(l=>l.rate===undefined)).toBe(true);
  expect(result.quote.sections[2].scope?.countertopSf).toBe(480);
  expect(result.quote.sections[3].scope?.countertopSf).toBe(360);
 });
 it('changes 48 to 50 units exactly once without rescaling fixed charges or other layouts',()=>{
  const before=rateAll(imported()),block=takeoffLayoutBlocks(before.sections)[0];
  const first=block.areas[0],fixed={id:'fixed',sectionId:first.id,kind:'item' as const,
   description:'Permit',pricingMode:'direct' as const,amount:75,customerVisible:true,includeInTotal:true};
  const source={...before,lines:[...before.lines,fixed]};
  expect(quoteTotal(source)).toBe(104475);
  const changed=changeLayoutQuantity(source,block.layout!.id,50);
  expect('error' in changed).toBe(false);
  if('error' in changed)throw Error(changed.error);
  expect(changed.quote.sections.map(s=>s.scope?.countertopSf)).toEqual([1300,500,360]);
  expect(changed.quote.sections.map(s=>s.scope?.takeoffLayout?.quantity)).toEqual([50,50,36]);
  expect(changed.quote.lines.at(-1)).toBe(fixed);
  expect(quoteTotal(changed.quote)).toBe(108075);
  expect(source.sections[0].scope?.takeoffPieces?.[0].count).toBe(48);
  expect(changed.quote.sections[0].scope?.takeoffPieces?.reduce((n,p)=>n+takeoffPieceSf(p),0)).toBe(1300);
 });
 it('resizes managed sink rows, charges, exclusions and scope totals without touching manual work',()=>{
  const draft=rateAll(imported()),[kitchen,bath,other]=draft.sections;
  const sink=(id:string,count:number,patch:Partial<QuoteTakeoffSink>={}):QuoteTakeoffSink=>({
   id,name:id,category:'kitchen',count,unitPrice:75,includeInPricing:true,
   internalCostOverride:52.5,faucetHoleOffsetsIn:[0],...patch});
  let q=patchQuoteTakeoffSinks(draft,kitchen.id,[sink('k',48),sink('spare',48),sink('spec',48,{includeInPricing:false})]);
  q=patchQuoteTakeoffSinks(q,kitchen.id,q.sections[0].scope!.takeoffSinks!.map(s=>s.id==='spare'?
   {...s,includeInPricing:false,excludedFromContract:true}:s));
  q=patchQuoteTakeoffSinks(q,bath.id,[sink('v',96,{category:'vanity',unitPrice:25,faucetHoleOffsetsIn:[-4,0,4]})]);
  q=patchQuoteTakeoffSinks(q,other.id,[sink('other',36)]);
  const fixed:QuoteLine={id:'hardware',sectionId:kitchen.id,kind:'item',description:'Manual hardware',pricingMode:'quantity-rate',quantity:48,rate:5,customerVisible:true,includeInTotal:true};
  q={...q,lines:[...q.lines,fixed]};
  const snapshot=createQuoteRevisionSnapshot(q,timestamp,'Sent');
  const before=structuredClone(q),result=changeLayoutQuantity(q,kitchen.scope!.takeoffLayout!.id,50);
  if('error' in result)throw Error(result.error);
  const next=result.quote;
  expect(next.sections[0].scope?.takeoffSinks?.map(s=>s.count)).toEqual([50,50,50]);
  expect(next.sections[0].scope?.kitchenSinkCount).toBe(150);
  expect(next.sections[1].scope?.vanitySinkCount).toBe(100);
  expect(next.sections[2]).toBe(q.sections[2]);
  expect(next.sections[1].scope?.takeoffSinks?.[0].faucetHoleOffsetsIn).toEqual([-4,0,4]);
  expect(next.lines.filter(l=>l.takeoffSinkId).map(l=>[l.takeoffSinkId,l.quantity,l.rate,l.includeInTotal]))
   .toEqual([['k',50,75,true],['spare',50,75,false],['v',100,25,true],['other',36,75,true]]);
  expect(next.lines.find(l=>l.takeoffSinkId==='k')).toEqual({...q.lines.find(l=>l.takeoffSinkId==='k'),quantity:50});
  expect(next.lines.find(l=>l.id==='hardware')).toBe(fixed);
  expect(next.lines.some(l=>l.takeoffSinkId==='spec')).toBe(false);
  expect(quoteTotal(next)-quoteTotal(q)).toBe(3600+2*75+4*25);
  expect(q).toEqual(before);
  expect(snapshot.sections[0].scope?.takeoffSinks?.[0].count).toBe(48);
  expect(snapshot.customerTotal).toBe(quoteTotal(q));
  const reloaded=JSON.parse(JSON.stringify(next)) as Quote;
  const reverse=changeLayoutQuantity(reloaded,kitchen.scope!.takeoffLayout!.id,48);
  if('error' in reverse)throw Error(reverse.error);
  expect(quoteTotal(reverse.quote)).toBe(quoteTotal(q));
  expect(reverse.quote.sections[1].scope?.vanitySinkCount).toBe(96);
 });
 it('keeps explicit job totals fixed and updates live fixture quantities through resize and exclusion',()=>{
  const draft=rateAll(imported()), area=draft.sections[0], sectionId=area.id;
  area.scope!.takeoffPieces![0]={...area.scope!.takeoffPieces![0],count:1,quantityBasis:'per-job'};
  const sinks: QuoteTakeoffSink[]=[
   {id:'repeat',name:'Per apartment',category:'kitchen',count:48,includeInPricing:false,
    quantityBasis:'per-unit',sinkCutout:true,includeFaucetDrilling:true,faucetHoleOffsetsIn:[-2,0,2,2,99],hardwarePerSink:2},
   {id:'once',name:'One-off',category:'vanity',count:1,includeInPricing:false,
    quantityBasis:'per-job',sinkCutout:true,includeFaucetDrilling:true,faucetHoleOffsetsIn:[]},
   {id:'old',name:'Legacy spec',category:'vanity',count:48,includeInPricing:false,faucetHoleOffsetsIn:[0]},
   {id:'excluded',name:'Excluded',category:'vanity',count:48,includeInPricing:false,
    excludedFromContract:true,sinkCutout:true,includeFaucetDrilling:true,hardwarePerSink:3},
  ];
  const selected=patchQuoteTakeoffSinks(draft,sectionId,sinks);
  expect(selected.lines).toEqual(draft.lines);
  const measured=selected.sections[0];
  expect(measured.scope).toMatchObject({sinkCutoutCount:49,faucetDrillingCount:144,sinkHardwareCount:96});
  const makeCharge=(field:'sinkCutoutCount'|'faucetDrillingCount'|'sinkHardwareCount'):QuoteLine=>({
   id:field,sectionId,kind:'rate',description:field,pricingMode:'quantity-rate',unitLabel:'EA',
   rate:5,includeInTotal:true,customerVisible:true,...applyAreaScopeQuantity(measured,field,timestamp),
  });
  const captured:QuoteLine={...makeCharge('sinkCutoutCount'),id:'captured',
   quantity:12,quantitySource:{kind:'area-scope',sectionId,field:'sinkCutoutCount',capturedValue:12,appliedAt:timestamp}};
  const quote={...selected,lines:[...selected.lines,makeCharge('sinkCutoutCount'),makeCharge('faucetDrillingCount'),makeCharge('sinkHardwareCount'),captured]};
  const snapshot=createQuoteRevisionSnapshot(quote,timestamp,'Sent');
  const resized=changeLayoutQuantity(JSON.parse(JSON.stringify(quote)),area.scope!.takeoffLayout!.id,50);
  if('error' in resized)throw Error(resized.error);
  expect(resized.quote.sections[0].scope?.takeoffPieces?.map(piece=>piece.count)).toEqual([1,50,50]);
  expect(resized.quote.sections[0].scope?.takeoffSinks?.map(sink=>sink.count)).toEqual([50,1,50,50]);
  expect(resized.quote.lines.slice(-4).map(line=>line.quantity)).toEqual([51,150,100,12]);
  expect(snapshot.lines.slice(-4).map(line=>line.quantity)).toEqual([49,144,96,12]);
  const excluded=applyQuoteScopeRowBatch(resized.quote,[{kind:'sink',id:'repeat',sectionId}],'exclude');
  expect(excluded.lines.slice(-4).map(line=>line.quantity)).toEqual([1,0,0,12]);
  const deleted=applyQuoteScopeRowBatch(excluded,[{kind:'sink',id:'once',sectionId}],'delete');
  expect(deleted.lines.slice(-4).map(line=>line.quantity)).toEqual([0,0,0,12]);
 });
 it('validates every fixture before any area is resized; rejects fractional and oversized totals',()=>{
  const q=imported(),area=q.sections[1],id=area.scope!.takeoffLayout!.id;
  const sink=(count:number):QuoteTakeoffSink=>({id:'ambiguous',name:'Vanity',category:'vanity',count,includeInPricing:true,unitPrice:25});
  for(const [count,units] of [[47,50],[96,600],[0,50],[1.5,50]]){
   const withSink=patchQuoteTakeoffSinks(q,area.id,[sink(count)]);
   const before=structuredClone(withSink);
   expect(changeLayoutQuantity(withSink,id,units)).toMatchObject({error:expect.stringContaining('Every sink')});
   expect(withSink).toEqual(before);
  }
  const valid=patchQuoteTakeoffSinks(q,area.id,[sink(48)]);
  const stale={...valid,lines:valid.lines.map(l=>l.takeoffSinkId?{...l,quantity:47}:l)};
  expect(changeLayoutQuantity(stale,id,50)).toMatchObject({error:expect.stringContaining('linked sink charge')});
  const legacy={...valid,lines:valid.lines.filter(l=>!l.takeoffSinkId)};
  const result=changeLayoutQuantity(legacy,id,50);
  if('error' in result)throw Error(result.error);
  expect(result.quote.lines.some(l=>l.takeoffSinkId)).toBe(false);
  expect(result.quote.sections[1].scope?.vanitySinkCount).toBe(50);
 });
 it('recomputes Area sink aggregates when a managed charge quantity is edited',()=>{
  const q=imported(),section=q.sections[0];
  const withSink=patchQuoteTakeoffSinks(q,section.id,[
   {id:'sink',name:'Sink',category:'kitchen',count:48,unitPrice:75,includeInPricing:true},
   {id:'spec',name:'Spec',category:'kitchen',count:48,includeInPricing:false}
  ]);
  const line=withSink.lines.find(l=>l.takeoffSinkId==='sink')!;
  const next=syncManagedSinkLineEdit(withSink,line.id,{quantity:96});
  expect(next.sections[0].scope?.kitchenSinkCount).toBe(144);
  expect(next.sections[0].scope?.takeoffSinks?.map(s=>s.count)).toEqual([96,48]);
 });
 it('persists an atomic resize with rounding, undo/redo, and guards invalid managed line edits',()=>{
  const original=useQuoteStore.getState(),auth=useAuthStore.getState(),storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)});
  try{
   useAuthStore.setState({mode:'local',ready:true,organizationId:null,user:null});
   const draft=rateAll(imported()),area=draft.sections[0];
   const q=withPriceRounding(patchQuoteTakeoffSinks(draft,area.id,[{
    id:'fixture',name:'Kitchen sink',category:'kitchen',count:48,unitPrice:75.15,includeInPricing:true
   }]),undefined,100,'project-rounding');
   useQuoteStore.setState({quotes:[q],activeQuoteId:q.id,hydrated:true,undoStacks:{},redoStacks:{}});
   const store=useQuoteStore.getState(),get=()=>useQuoteStore.getState().quotes[0],line=q.lines.find(l=>l.takeoffSinkId==='fixture')!;
   for(const invalid of [0,-1,1.5,1001,undefined]) {
    store.updateLine(q.id,line.id,{quantity:invalid});
    expect(get()).toBe(q);
   }
   expect(store.changeTakeoffLayoutQuantity(q.id,area.scope!.takeoffLayout!.id,50)).toBeUndefined();
   const resized=get(),total=quoteTotal(resized);
   expect(total%100).toBe(0);
   expect(reconcilePriceRounding(resized)).toBe(resized);
   expect(resized.sections[0].scope?.kitchenSinkCount).toBe(50);
   expect(resized.lines.find(l=>l.id===line.id)?.quantity).toBe(50);
   expect(useQuoteStore.getState().undoStacks[q.id]).toHaveLength(1);
   expect(localQuoteRepository.load()?.quotes[0].lines).toEqual(resized.lines);
   expect(localQuoteRepository.load()?.quotes[0].sections).toEqual(resized.sections);
   store.undoQuote(q.id);expect(quoteTotal(get())).toBe(quoteTotal(q));
   expect(get().sections[0].scope?.kitchenSinkCount).toBe(48);
   store.redoQuote(q.id);expect(quoteTotal(get())).toBe(total);
   expect(get().sections[0].scope?.kitchenSinkCount).toBe(50);
  }finally{useQuoteStore.setState(original);useAuthStore.setState(auth);vi.unstubAllGlobals();}
 });
 it('rejects nonintegral per-layout quantities and out-of-range counts without a partial update',()=>{
  const q=imported(),layout=q.sections[0].scope!.takeoffLayout!;
  q.sections[0].scope!.takeoffPieces![0].count=47;
  expect(changeLayoutQuantity(q,layout.id,50)).toHaveProperty('error');
  expect(q.sections[1].scope?.takeoffLayout?.quantity).toBe(48);
  expect(changeLayoutQuantity(imported(),layout.id,0)).toHaveProperty('error');
  const q2=imported(),layout2=q2.sections[0].scope!.takeoffLayout!;
  q2.sections[0].scope!.takeoffPieces![0].count=96;
  expect(changeLayoutQuantity(q2,layout2.id,600)).toHaveProperty('error');
 });
 it('guards duplicate import, unsupported selections, frozen quotes and pricing schedules',()=>{
  const groups=previewCadLiteTakeoffs(JSON.stringify(cad)).groups,q=imported();
  expect(countExistingCadAreas(q,groups)).toBe(3);
  expect(appendCadHierarchy(q,groups,false)).toBeUndefined();
  expect(appendCadHierarchy(q,groups,true)?.quote.sections).toHaveLength(6);
  expect(appendCadHierarchy(blank(),[groups[0],{...groups[1],blocked:'Unsupported'}],false)).toBeUndefined();
  expect(appendCadHierarchy({...blank(),status:'Sent'},groups,false)).toBeUndefined();
  expect(appendCadHierarchy({...blank(),documentType:'pricing-schedule'},groups,false)).toBeUndefined();
  expect(changeLayoutQuantity({...q,status:'Sent'},q.sections[0].scope!.takeoffLayout!.id,50)).toHaveProperty('error');
 });
 it('adds an empty Area under a layout and keeps manual standalone quotes unchanged',()=>{
  expect(newTakeoffPiece(1,48).count).toBe(48);
  expect(newTakeoffPiece(1,0).count).toBe(1);
  expect(newTakeoffPiece(1).count).toBe(1);
  const plain=blank(),layout={id:'manual',name:'Custom unit',quantity:4};
  const added=appendLayoutArea(plain,layout,'Kitchen')!;
  expect(added.sections[0]).toMatchObject({title:'Custom unit · Kitchen',scope:{takeoffLayout:layout,takeoffPieces:[]}});
  const more=appendLayoutArea(added,layout,'Bath')!;
  expect(takeoffLayoutBlocks(more.sections)).toHaveLength(1);
  expect(appendLayoutArea(more,{...layout,quantity:8},'Porch')).toBeUndefined();
  const legacy:QuoteSection={id:'legacy',title:'Kitchen',customerVisible:true};
  expect(takeoffLayoutBlocks([legacy])).toEqual([{areas:[legacy],inconsistent:false}]);
 });
 it('keeps frozen hierarchy and totals intact, and omits internal grouping from customer receipts',()=>{
  const draft=rateAll(imported());
  const issued=createQuoteRevisionSnapshot(draft,timestamp,'Sent');
  const result=changeLayoutQuantity(draft,draft.sections[0].scope!.takeoffLayout!.id,50);
  expect('quote' in result).toBe(true);
  expect(issued.sections[0].scope?.takeoffLayout?.quantity).toBe(48);
  expect(issued.sections[0].scope?.takeoffPieces?.[0].takeoffGroup?.name).toBe('Main');
  expect(issued.customerTotal).toBe(104400);
  const restored=JSON.parse(JSON.stringify(draft)) as Quote;
  expect(restored.sections).toEqual(draft.sections);
  expect(customerReceiptSections(issued.sections).every(s=>!s.scope)).toBe(true);
 });
 it('copies related Areas to a new quote as a new independent layout',()=>{
  const source=imported();
  const result=copyQuoteAreasFromSource({...blank(),id:'target'},source,source.sections.slice(0,2).map(s=>s.id))!;
  const copied=takeoffLayoutBlocks(result.quote.sections);
  expect(copied).toHaveLength(1);
  expect(copied[0].layout?.id).not.toBe(source.sections[0].scope?.takeoffLayout?.id);
  expect(copied[0].layout?.quantity).toBe(48);
  expect(copied[0].areas).toHaveLength(2);
 });
});


describe('multifamily layout occurrences',()=>{
 const placements=[{building:'North',floor:'1',units:20},{building:'South',floor:'2',units:30}];
 const assigned=(q:Quote,rows=placements)=>{
  const layout=takeoffLayoutBlocks(q.sections)[0].layout!;
  const result=changeLayoutOccurrences(q,layout.id,rows,'ADA');
  if('error' in result)throw Error(result.error);
  return result.quote;
 };
 it('saves one layout across its Areas, resizes linked work once, and retains fixed selling work',()=>{
  const q:Quote=rateAll(imported());
  const id=q.sections[0].scope!.takeoffLayout!.id;
  q.lines.push({id:'permit',sectionId:q.sections[0].id,kind:'item',description:'Permit',
   pricingMode:'direct',amount:75,customerVisible:true,includeInTotal:true});
  const next=assigned(q);
  expect(next.sections.slice(0,2).map(area=>area.scope?.takeoffLayout)).toEqual([
   {id,name:'A1',quantity:50,variant:'ADA',occurrences:placements},
   {id,name:'A1',quantity:50,variant:'ADA',occurrences:placements},
  ]);
  expect(next.sections[0].scope?.takeoffPieces?.[0].count).toBe(50);
  expect(q.sections[0].scope?.takeoffPieces?.[0].count).toBe(48);
  expect(next.sections[2]).toBe(q.sections[2]);
  expect(changeLayoutQuantity(next,id,51)).toHaveProperty('error');
  expect(multifamilyRollup(next).buildings).toMatchObject([
   {name:'North',units:20,measuredSf:720,selling:36000,floors:[{name:'1',units:20}]},
   {name:'South',units:30,measuredSf:1080,selling:54000,floors:[{name:'2',units:30}]},
  ]);
  expect(multifamilyRollup(next).unassigned).toMatchObject({units:36,selling:18075});
  const redistributed=assigned(next,[{building:'North',floor:'1',units:25},{building:'South',floor:'2',units:25}]);
  expect(redistributed.lines).toBe(next.lines);
  expect(quoteTotal(redistributed)).toBe(quoteTotal(next));
  const cleared=assigned(redistributed,[]);
  expect(cleared.sections[0].scope?.takeoffLayout).toMatchObject({quantity:50,occurrences:undefined});
  expect(changeLayoutQuantity(cleared,id,51)).not.toHaveProperty('error');
  expect(appendLayoutArea(next,{id,name:'A1',quantity:50},'Laundry')?.sections.at(-1)?.scope?.takeoffLayout?.occurrences).toEqual(placements);
 });
 it('rejects conflicting, oversized and frozen occurrence edits without resizing scope',()=>{
  const q=rateAll(imported()),id=q.sections[0].scope!.takeoffLayout!.id;
  const before=structuredClone(q);
  expect(changeLayoutOccurrences(q,id,[{building:' North ',floor:'1',units:1},{building:'north',floor:'1',units:2}],'')).toHaveProperty('error');
  expect(changeLayoutOccurrences(q,id,[{building:'North',floor:'1',units:1001}],'')).toHaveProperty('error');
  expect(changeLayoutOccurrences({...q,status:'Sent'},id,placements,'')).toHaveProperty('error');
  expect(q).toEqual(before);
 });
 it('rounds per unit in the preview and excludes per-job work from floors',()=>{
  const q=assigned(rateAll(imported()));
  const area=q.sections[0],layout=area.scope!.takeoffLayout!;
  area.scope!.takeoffPieces!.push({id:'fixed-piece',name:'One-off',count:1,quantityBasis:'per-job',lengthIn:12,widthIn:12});
  area.scope!.takeoffSinks=[{id:'fixed-sink',name:'One-off vanity',category:'vanity',count:1,quantityBasis:'per-job',includeInPricing:false}];
  const repeat=multifamilyRollup(q);
  expect(repeat.unassigned.vanitySinks).toBe(1);
  expect(repeat.unassigned.measuredSf).toBe(361);
  expect(repeat.buildings.reduce((sum,item)=>sum+item.selling,repeat.unassigned.selling)).toBe(quoteTotal(q));
  expect(repeat.layouts.find(item=>item.id===layout.id)?.fixedSelling).toBe(q.lines[0].rate!*q.lines[0].quantity!);
  const snapshot=createQuoteRevisionSnapshot(q,timestamp,'Sent');
  expect(snapshot.sections[0].scope?.takeoffLayout?.occurrences).toEqual(placements);
  expect(customerReceiptSections(snapshot.sections)[0].scope).toBeUndefined();
 });
 it('reconciles the synthetic 29-plan reference case to 28 quoted layouts, 241 units and historical rollup targets',()=>{
  const q=blank();
  const sfPerUnit=15485.690972/241;
  const plans=Array.from({length:29},(_,index)=>({index,active:index<28,units:index===27?25:8}));
  for(const {index,units} of plans.filter(plan=>plan.active)){
   const id='layout-'+index,areaId='area-'+index,price=index===27?(50167100-216*208175)/2500:2081.75;
   q.sections.push({id:areaId,title:id,customerVisible:true,scope:{
    takeoffLayout:{id,name:id,quantity:units,occurrences:[{
     building:'Building '+Math.floor(index%12/4),floor:String(index%4+1),units,
    }]},
    takeoffPieces:[{id:'piece-'+id,name:'Top',lengthIn:sfPerUnit*12,widthIn:12,count:units,quantityBasis:'per-unit'}],
    takeoffSinks:[{id:'k-'+id,name:'Kitchen',category:'kitchen',count:units,includeInPricing:false},
     {id:'v-'+id,name:'Vanity',category:'vanity',count:2*units,includeInPricing:false},
     ...(index===0?[{id:'spare-vanities',name:'One-time vanities',category:'vanity' as const,count:2,
      quantityBasis:'per-job' as const,includeInPricing:false}]:[])],
   }});
   q.lines.push({id:'sell-'+id,sectionId:areaId,kind:'material',description:'Countertops',pricingMode:'quantity-rate',
    quantity:sfPerUnit*units,rate:price/sfPerUnit,customerVisible:true,includeInTotal:true,
    quantitySource:{kind:'area-scope',sectionId:areaId,syncMode:'live',field:'countertopSf',capturedValue:sfPerUnit*units,appliedAt:timestamp}});
  }
  const report=multifamilyRollup(q);
  expect(report.layouts).toHaveLength(28);
  expect(report.buildings.map(building=>building.floors.length)).toEqual([4,4,4]);
  expect(report.layoutTotals).toMatchObject({units:241,kitchenSinks:241,vanitySinks:484});
  expect(report.layoutTotals.measuredSf).toBeCloseTo(15485.690972,6);
  expect(report.unassigned.vanitySinks).toBe(2);
  expect(report.unitRoundedQuoteTotal).toBe(501671);
  expect(multifamilyRollup(q,{roundUnitSf:true,roundUnitDollars:true}).unitRoundedQuoteTotal).toBeGreaterThan(501671);
  expect(multifamilyRollup(JSON.parse(JSON.stringify(q)))).toEqual(report);
 });
});


describe('multifamily billing reconciliation',()=>{
 const settings={roundUnitSf:false,roundUnitDollars:true};
 const plan=(quote:Quote)=>planMultifamilyBilling(quote,settings,id=>'billing-'+id);
 const placed=():Quote=>{
  let q:Quote=rateAll(imported());
  for(const {layout} of takeoffLayoutBlocks(q.sections)){
   if(!layout)continue;
   const result=changeLayoutOccurrences(q,layout.id,[{building:'A',floor:'1',units:layout.quantity}],'');
   if('error' in result)throw Error(result.error);
   q=result.quote;
  }
  q.lines[0].rate=50.01;
  q.lines.push({id:'tax',kind:'tax',description:'Recorded tax',pricingMode:'direct',amount:10,
   customerVisible:true,includeInTotal:true});
  return q;
 };
 it('reconciles saved adjustments, allocated floor sales, recorded tax, and the frozen sanitized receipt',()=>{
  const base=withPriceRounding(placed(),undefined,5,'round');
  const applied=plan(base).quote!;
  expect(applied.lines.filter(isMultifamilyBillingLine)).toHaveLength(2);
  expect(applied.lines.find(line=>line.id==='tax')?.amount).toBe(10);
  expect(applied.sections).toBe(base.sections);
  expect(multifamilyBillingNeedsRefresh(applied)).toBe(false);
  expect(multifamilyBillingNeedsRefresh(JSON.parse(JSON.stringify(applied)))).toBe(false);
  expect(()=>assertQuoteHasNoPricingBlockers(applied)).not.toThrow();
  const rollup=multifamilyRollup(applied);
  expect(rollup.buildings[0].floors[0].selling+rollup.outsideLayoutSelling).toBe(quoteTotal(applied));
  const snapshot=createQuoteRevisionSnapshot(applied,timestamp,'Sent');
  const publicLines=customerReceiptLines(snapshot.lines,snapshot.sections);
  expect(quoteLinesTotal(publicLines)).toBe(snapshot.customerTotal);
  expect(JSON.stringify(publicLines)).not.toContain('basisKey');
  expect(planMultifamilyBilling(applied,null,()=> 'unused').quote?.lines).toEqual(base.lines);
  expect(plan({...applied,status:'Sent'}).error).toBeTruthy();
 });
 it('blocks unassigned units and requires reapplying when a floor or rate changes',()=>{
  expect(plan(rateAll(imported())).error).toMatch(/building and floor/);
  const applied=plan(placed()).quote!;
  const changed=structuredClone(applied);
  changed.lines[0].rate=51;
  expect(multifamilyBillingNeedsRefresh(changed)).toBe(true);
  expect(()=>assertQuoteHasNoPricingBlockers(changed)).toThrow(/Refresh per-unit billing/);
  const replanned=plan(changed).quote!;
  expect(multifamilyBillingNeedsRefresh(replanned)).toBe(false);
  const layout=replanned.sections[0].scope!.takeoffLayout!;
  const moved=changeLayoutOccurrences(replanned,layout.id,[{building:'A',floor:'2',units:layout.quantity}],'');
  expect('quote' in moved&&multifamilyBillingNeedsRefresh(moved.quote)).toBe(true);
 });
});
