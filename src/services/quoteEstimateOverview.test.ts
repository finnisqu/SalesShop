import {describe,it,expect} from 'vitest';
import type {Quote,QuoteSection,QuoteLine} from '../types/quote';
import {quoteTotal} from '../types/quote';
import {areaColumnFacts,areaColumnHeaders,areaEstimateFindings,quoteEstimateOverview} from './quoteEstimateOverview';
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
