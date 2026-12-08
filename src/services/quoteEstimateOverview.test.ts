import {allocateProjectCostsBySf,projectCostLines} from './quoteProjectCostProjection';
import {projectCostMetadata,writeProjectCost,type ProjectCostInput} from './quoteProjectCosts';
import {quoteCloudLineMetadata,quoteCloudLineReference} from './quoteCloudLineMetadata';
import {customerReceiptLines} from './quoteCustomerReceipt';
import {reviewCostFields} from './quoteReviewCostEditing';
import {describe,it,expect} from 'vitest';
import type {Quote,QuoteSection,QuoteLine} from '../types/quote';
import {quoteTotal} from '../types/quote';
import {areaColumnFacts,areaColumnHeaders,areaEstimateFindings,quoteEstimateOverview,marginTarget} from './quoteEstimateOverview';
import {quoteColumnGroups,quoteColumnsFor} from './quoteColumnViews';
import {createQuoteSlabPool} from './quoteSharedSlabs';
import {planQuoteProductionBaseline} from './quoteProductionBaseline';
const today=new Date('2026-12-07T12:00:00Z');
const section=(id:string,sf:number):QuoteSection=>({id,title:id,customerVisible:true,scope:{
 countertopSf:sf,takeoffPieces:[{id:id+'-p',name:'Top',lengthIn:sf*12,widthIn:12,count:1}],takeoffMaterial:'Quartz',shopCostRateSf:10,installCostRateSf:5,
 takeoffMaterialReference:{materialId:'m1',variantId:'v1',stockProgram:false,pricingSource:'manual-line-rate',
  snapshot:{capturedAt:'2026-12-07',materialId:'m1',materialName:'Quartz',materialType:'Quartz',stockProgram:false,
   supplier:'Supplier A',areaSf:80,slabCost:600,costPerSf:7.5,sourceEffectiveDate:'2024-01-01'}},
}});
const line=(id:string,patch:Partial<QuoteLine>):QuoteLine=>({id,kind:'material',description:id,
 pricingMode:'direct',amount:0,includeInTotal:true,customerVisible:true,...patch});
const fixture=():Quote=>({id:'q',title:'QC',status:'Draft',documentType:'quote',
 sections:[section('Kitchen',40),section('Bath',12)],
 lines:[line('K',{sectionId:'Kitchen',amount:2000}),line('B',{sectionId:'Bath',amount:600}),
  line('General',{kind:'item',amount:200,internalCost:50}),line('tax',{kind:'tax',amount:100})],
} as Quote);

describe('private Quick Quote estimating overview',()=>{
 it('uses pooled material allocations exactly once plus General expenses, excluding tax from margin',()=>{
  const q=fixture();q.slabPools=[createQuoteSlabPool(q,['Kitchen','Bath'],{id:'p',label:'Shared',slabAreaSf:80,slabCost:600,yield:.65})!];
  const before=JSON.stringify(q);
  const estimate=quoteEstimateOverview(q,today);
  expect(estimate).toMatchObject({total:2900,tax:100,sales:2800,material:600,production:780,
   remaining:50,knownCost:1430,complete:true,covered:2,measured:2,spread:1370,marginPercent:48.9});
  expect(estimate.findings.filter(f=>f.label==='Older supplier price')).toHaveLength(2);
  expect(JSON.stringify(q)).toBe(before);
 });
 it('does not report a margin when any required buying or production input is missing',()=>{
  const q=fixture();delete q.sections[0].scope!.shopCostRateSf;
  const result=quoteEstimateOverview(q,today);
  expect(result.complete).toBe(false);expect(result.marginPercent).toBeUndefined();expect(result.spread).toBeUndefined();
  expect(result.findings).toEqual(expect.arrayContaining([expect.objectContaining({areaId:'Kitchen',label:'Incomplete estimate'})]));
  const preview=planQuoteProductionBaseline(q,{shop:10,install:5})!;
  expect(quoteEstimateOverview(preview.quote,today).complete).toBe(true);
  expect(quoteTotal(preview.quote)).toBe(quoteTotal(q));
  expect(q.sections[0].scope?.shopCostRateSf).toBeUndefined();
 });
 it('keeps unknown General costs and zero known cost distinct',()=>{
  const q=fixture();q.lines[2].internalCost=undefined;
  expect(quoteEstimateOverview(q,today).findings).toEqual(expect.arrayContaining([expect.objectContaining({areaId:null,label:'Incomplete General costs'})]));
  expect(quoteEstimateOverview(q,today).marginPercent).toBeUndefined();
  q.lines[2].internalCost=0;
  q.sections=[];
  q.lines=q.lines.filter(l=>!l.sectionId);
  expect(quoteEstimateOverview(q,today)).toMatchObject({complete:true,knownCost:0,sales:200,marginPercent:100});
 });
 it('never treats invalid or missing piece dimensions as covered merely because other work has costs',()=>{
  const q=fixture();
  q.sections[0].scope!.takeoffPieces=[
   {id:'valid',name:'Top',lengthIn:48,widthIn:24,count:1},
   {id:'missing',name:'Side',lengthIn:48,count:1}];
  expect(areaEstimateFindings(q,q.sections[0],today)).toEqual(expect.arrayContaining([expect.objectContaining({label:'Check piece dimensions'})]));
  expect(quoteEstimateOverview(q,today).marginPercent).toBeUndefined();
 });
 it('preserves snapshots, uses dated supplier evidence and returns aligned column headings',()=>{
  const q=fixture(),columns=quoteColumnsFor(quoteColumnGroups);
  const facts=areaColumnFacts(q,q.sections[0],columns,today);
  expect(facts.map(f=>f.label)).toEqual(quoteColumnGroups.flatMap(g=>areaColumnHeaders[g]));
  expect(facts.find(f=>f.label==='Price effective')).toMatchObject({value:'2024-01-01',warning:true});
  expect(facts.find(f=>f.label==='Buying $/SF')).toMatchObject({value:'$7.50'});
  expect(facts.find(f=>f.label==='Supplier')).toMatchObject({value:'Supplier A'});
  expect(areaColumnFacts(q,q.sections[0],quoteColumnsFor([]),today)).toEqual([]);
 });
 it('flags an invalid explicit pool and withholds the complete margin',()=>{
  const q=fixture();q.slabPools=[createQuoteSlabPool(q,['Kitchen','Bath'],{id:'p',label:'Shared',slabAreaSf:80,slabCost:600,yield:.65})!];
  q.slabPools[0].slabAreaSf=0;
  const result=quoteEstimateOverview(q,today);
  expect(result.complete).toBe(false);
  expect(result.findings.some(f=>f.label==='Review shared slab pool')).toBe(true);
 });
});

describe('profitability guidance',()=>{
 it('reconciles pre-tax area, general and project figures with pooled materials, discounts and explicit zero costs',()=>{
  const q=fixture();q.slabPools=[createQuoteSlabPool(q,['Kitchen','Bath'],{id:'p',label:'Shared',slabAreaSf:80,slabCost:600,yield:.65})!];
  q.lines.push(line('area-tax',{kind:'tax',sectionId:'Kitchen',amount:200}),
   line('discount',{kind:'discount',sectionId:'Bath',amount:50}),
   line('general-sink',{kind:'sink',amount:150,internalCost:75}));
  q.sections[0].scope!.targetMargin=.45;
  const result=quoteEstimateOverview(q,today);
  expect(result).toMatchObject({tax:300,sales:2900,material:600,shop:520,install:260,sinks:75,otherCosts:50,knownCost:1505,spread:1395,marginPercent:48.1});
  expect(result.rows.map(r=>r.label)).toEqual(['Kitchen','Bath','General charges']);
  expect(result.rows[0]).toMatchObject({sales:2000,tax:200,targetMargin:.45});
  expect(result.rows[2]).toMatchObject({sales:350,knownCost:125,sink:75,spread:225});
  expect(result.rows.reduce((n,r)=>n+r.sales,0)).toBe(result.sales);
  expect(result.rows.reduce((n,r)=>n+r.knownCost,0)).toBe(result.knownCost);
  expect(result.rows.reduce((n,r)=>n+(r.spread??0),0)).toBe(result.spread);
  expect(marginTarget(result,.50)).toEqual({sales:3010,difference:110});
 });
 it('does not double count measured General work or lose orphan lines and charges',()=>{
  const q=fixture(); q.sections[0].title='General Takeoffs';
  q.lines.push(line('orphan',{kind:'item',sectionId:'missing',amount:100,internalCost:20}));
  const r=quoteEstimateOverview(q,today);
  expect(r.rows).toHaveLength(3);
  expect(r.rows[0]).toMatchObject({areaId:'Kitchen',sales:2000});
  expect(r.rows[2]).toMatchObject({areaId:null,sales:300,knownCost:70});
  expect(r.rows.reduce((n,x)=>n+x.knownCost,0)).toBe(r.knownCost);
 });
 it('withholds profit and targets for incomplete rows including invalid dimensions, while keeping complete areas usable',()=>{
  const q=fixture();q.sections[0].scope!.takeoffPieces![0].widthIn=0;
  const result=quoteEstimateOverview(q,today);
  expect(result.complete).toBe(false);
  expect(marginTarget(result,.3)).toBeUndefined();
  expect(result.rows[0].marginPercent).toBeUndefined();
  expect(result.rows[1].complete).toBe(true);
  expect(marginTarget(result.rows[1],.3)).toBeDefined();
  expect(areaColumnFacts(q,q.sections[0],quoteColumnsFor(['cost']),today).find(f=>f.label==='Margin')).toMatchObject({value:'Incomplete'});
 });
 it('rounds target sales upward, treats blank and invalid targets as unavailable, and preserves negative profit',()=>{
  const estimate={knownCost:334,sales:300,complete:true};
  expect(marginTarget(estimate,.3)).toEqual({sales:477.15,difference:177.15});
  expect(marginTarget(estimate,undefined)).toBeUndefined();
  expect(marginTarget(estimate,NaN)).toBeUndefined();
  expect(marginTarget(estimate,.96)).toBeUndefined();
  expect(marginTarget(estimate,-.1)).toBeUndefined();
  expect(marginTarget({...estimate,complete:false},.3)).toBeUndefined();
  const q=fixture();q.lines[2].internalCost=5000;
  expect(quoteEstimateOverview(q,today).spread).toBeLessThan(0);
 });
});


describe('project cost ledger',()=>{
 const freight:ProjectCostInput={name:'Ocean freight',category:'freight',basis:'container',status:'estimated',quantity:2,cost:1250};
 it('counts private costs once and preserves receipt lines and quote total through reload',()=>{
  const q=fixture(),before=quoteEstimateOverview(q,today);
  const saved=writeProjectCost(q,undefined,freight,()=> 'freight')!;
  const entry=saved.lines.at(-1)!;
  const encoded=JSON.parse(JSON.stringify(quoteCloudLineReference(entry)));
  const reloaded={...saved,lines:[...q.lines,{...entry,rateReference:undefined,internalOnlyCost:undefined,unitCost:undefined,
   ...quoteCloudLineMetadata(encoded)}]};
  const estimate=quoteEstimateOverview(reloaded,today);
  expect(projectCostMetadata(reloaded.lines.at(-1)!)).toEqual({category:'freight',basis:'container',status:'estimated'});
  expect(estimate.knownCost-before.knownCost).toBe(2500);
  expect(estimate.marginPercent).toBeLessThan(before.marginPercent!);
  expect(quoteTotal(reloaded)).toBe(quoteTotal(q));
  expect(customerReceiptLines(reloaded.lines,reloaded.sections)).toEqual(customerReceiptLines(q.lines,q.sections));
  expect(reviewCostFields(reloaded,null).some(field=>field.key==='line:freight')).toBe(false);
 });
 it('leaves unknown costs incomplete and updates the same row through confirmation and removal',()=>{
  const q=fixture(),original=quoteEstimateOverview(q,today).knownCost;
  const estimate=writeProjectCost(q,undefined,{...freight,quantity:undefined},()=> 'freight')!;
  expect(quoteEstimateOverview(estimate,today)).toMatchObject({complete:false,knownCost:original});
  expect(writeProjectCost(estimate,'freight',{...freight,status:'confirmed',cost:undefined})).toBeNull();
  const confirmed=writeProjectCost(estimate,'freight',{...freight,basis:'flat',status:'confirmed',cost:3000})!;
  expect(confirmed.lines).toHaveLength(q.lines.length+1);
  expect(confirmed.lines.at(-1)).toMatchObject({id:'freight',internalCost:3000,customerVisible:false});
  expect(quoteEstimateOverview(confirmed,today).knownCost-original).toBe(3000);
  expect(writeProjectCost(confirmed,'freight',null)?.lines).toEqual(q.lines);
  expect(writeProjectCost({...q,status:'Sent'},undefined,freight)).toBeNull();
  expect(writeProjectCost(q,'General',null)).toBeNull();
  expect(writeProjectCost(q,undefined,{...freight,quantity:-1})).toBeNull();
 });
});


describe('linked project cost bases and shared allocation',()=>{
 it('resolves measured SF and pooled buying independently and never compounds ledger costs',()=>{
  const q=fixture();
  const freight=writeProjectCost(q,undefined,{name:'Handling',category:'handling',basis:'measured-sf',status:'estimated',cost:2},()=> 'handling')!;
  const withTariff=writeProjectCost(freight,undefined,{name:'Tariff',category:'tariff',basis:'material-percent',status:'estimated',cost:10},()=> 'tariff')!;
  const costs=(quote:Quote)=>projectCostLines(quote).slice(-2).map(line=>line.internalCost);
  const initial=[104,60];
  expect(costs(withTariff)).toEqual(initial);
  expect(quoteEstimateOverview(withTariff,today).knownCost-quoteEstimateOverview(q,today).knownCost).toBe(164);

  const resized=structuredClone(withTariff);
  resized.sections[0].scope!.takeoffPieces![0].lengthIn=39*12;
  expect(costs(resized)).toEqual([102,60]);
  const buyingUpdate=structuredClone(withTariff);
  buyingUpdate.sections.forEach(section=>{section.scope!.slabCostOverride=700;});
  expect(costs(buyingUpdate)).toEqual([104,70]);

  const noCost=structuredClone(withTariff);
  delete noCost.sections[0].scope?.takeoffMaterialReference;
  expect(costs(noCost)).toEqual([104,undefined]);
  expect(quoteEstimateOverview(noCost,today).complete).toBe(false);
  const noMeasure=structuredClone(withTariff);
  delete noMeasure.sections[0].scope?.takeoffPieces?.[0].lengthIn;
  expect(costs(noMeasure)).toEqual([undefined,undefined]);
  expect(allocateProjectCostsBySf(noMeasure,10)).toEqual([]);
  expect(costs(JSON.parse(JSON.stringify(withTariff)))).toEqual(initial);
  expect(withTariff.lines.at(-1)).toMatchObject({quantity:undefined,internalCost:undefined,unitCost:10});
  expect(quoteTotal(withTariff)).toBe(quoteTotal(q));
 });
 it('allocates the known subtotal in cents across measured Areas without changing accounting totals',()=>{
  const q=fixture();
  q.sections=[section('A',10),section('B',10),section('C',10)];
  const before=JSON.stringify(q);
  const slices=allocateProjectCostsBySf(q,10);
  expect(slices.map(slice=>slice.amount)).toEqual([3.33,3.34,3.33]);
  expect(slices.reduce((sum,slice)=>sum+Math.round(slice.amount*100),0)).toBe(1000);
  expect(JSON.stringify(q)).toBe(before);
  expect(writeProjectCost(q,undefined,{name:'Tariff',category:'tariff',basis:'material-percent',
   status:'estimated',cost:101})).toBeNull();
 });
});
