import {describe,it,expect,vi} from 'vitest';
import {quoteTotal,type Quote} from '../types/quote';
import {planAreaSellingRate,planQuoteSellingRates} from './quoteLinkedSellingRate';
import {withPriceRounding} from './quotePriceRounding';
import {useQuoteStore} from '../store/quoteStore';
import {useAuthStore} from '../store/authStore';
import {quotePricingScenarios} from './quotePricingScenarios';

const quote=():Quote=>({
 id:'estimate',quoteNumber:'DRAFT-estimate',documentType:'quote',
 originalQuoteDate:'2026-11-02',quoteDate:'2026-11-02',revision:0,status:'Draft',
 title:'Pricing review fixture',customerColumns:{quantity:true,rate:true,lineAmount:true},
 customerNotes:'',internalNotes:'',createdAt:'2026-11-02',updatedAt:'2026-11-02',
 history:[],sections:[{id:'kitchen',title:'Kitchen',customerVisible:true,
  scope:{takeoffPieces:[{id:'p1',name:'top',lengthIn:72,widthIn:20,count:1}],
   takeoffMaterial:'Quartz',slabAreaOverrideSf:20,slabCostOverride:50,
   slabCountOverride:1,shopCostOverride:30,installCostOverride:20}}],
 lines:[{id:'surface',sectionId:'kitchen',kind:'material',
  description:'Quartz',pricingMode:'quantity-rate',quantity:10,rate:50,internalCost:100,
  includeInTotal:true,customerVisible:true,
  quantitySource:{kind:'area-scope',sectionId:'kitchen',field:'countertopSf',
   capturedValue:10,appliedAt:'2026-11-02',syncMode:'live'}}],
});
describe('quote wide pricing scenarios',()=>{
 it('preserves actual total and compares cost-covered scenarios without writing quote',()=>{
  const q=quote(),old=JSON.stringify(q);
  const s=quotePricingScenarios(q);
  expect(s.complete).toBe(true);
  expect(s.knownCosts).toBe(150);
  expect(s.totalSf).toBe(10);
  expect(s.current.price).toBe(500);
  expect(s.current.margin).toBe(70);
  expect(s.target.price).toBe(214.29);
  expect(s.bySf.price).toBe(500);
  expect(s.bySlab.price).toBe(110);
  expect(JSON.stringify(q)).toBe(old);
 });
 it('does not present missing costs as a confirmed margin',()=>{
  const q=quote();
  delete q.sections[0].scope?.shopCostOverride;
  const s=quotePricingScenarios(q);
  expect(s.complete).toBe(false);
  expect(s.target.price).toBeUndefined();
  expect(s.current.margin).toBeUndefined();
  expect(s.missing.join(' ')).toContain('Fabrication');
 });
 it('can compare a temporary per-SF override and per-unit view',()=>{
  const s=quotePricingScenarios(quote(),.30,2.2,60,5);
  expect(s.bySf.price).toBe(600);
  expect(s.bySf.perUnit).toBe(120);
  expect(s.bySlab.perUnit).toBe(22);
 });
});

describe('consistent private pricing basis',()=>{
 it('holds recorded taxes fixed but excludes them from current and hypothetical profit and unit comparisons',()=>{
  const q=quote();q.lines.push({id:'tax',kind:'tax',description:'Tax',pricingMode:'direct',amount:50,includeInTotal:true,customerVisible:true,sectionId:'kitchen'});
  const s=quotePricingScenarios(q,.3,2.2,60,5);
  expect(s.current).toMatchObject({price:550,profit:350,margin:70,perSf:50,perUnit:100});
  expect(s.target).toMatchObject({price:264.29,profit:64.29,margin:30});
  expect(s.bySf).toMatchObject({price:650,profit:450,margin:75,perUnit:120});
  expect(s.current.margin).toBe(s.estimate.marginPercent);
  expect(quotePricingScenarios(q,null).target.price).toBeUndefined();
 });
 it('uses manually entered and billed rounded SF and fractional slab buying quantity',()=>{
  const q=quote();const scope=q.sections[0].scope!;
  scope.takeoffPieces=[];scope.countertopSf=10.1;scope.billableSfRounding='whole-up';scope.slabPurchaseQuantityOverride=.5;
  const s=quotePricingScenarios(q,.3,2.2,50);
  expect(s.totalSf).toBe(11);
  expect(s.bySf.price).toBe(550);
  expect(s.bySlab.price).toBe(55);
 });
 it('withholds alternatives if there is no measured surface instead of showing the current price twice',()=>{
  const q=quote();q.sections[0].scope!.takeoffPieces=[];
  const s=quotePricingScenarios(q);
  expect(s.bySf.price).toBeUndefined();
  expect(s.bySlab.price).toBeUndefined();
 });
});


describe('cost-derived countertop rates',()=>{
 const worksheet=()=>{
  const q=quote(),sf=21.958333333;
  q.sections[0].scope={countertopSf:sf,billableSfRounding:'whole-up',shopCostRateSf:14.5,installCostRateSf:5,
   takeoffMaterialReference:{pricingSource:'manual-line-rate',stockProgram:false,sourceCostPerSf:39,
    snapshot:{capturedAt:q.createdAt,materialId:'stone',materialName:'Sample quartz',materialType:'Quartz',
     stockProgram:false,lengthIn:130,widthIn:65}}};
  q.lines[0]={...q.lines[0],quantity:22,internalCost:undefined,
   quantitySource:{...q.lines[0].quantitySource!,capturedValue:22}};
  return withPriceRounding(q,undefined,1,'round');
 };
 it('matches worksheet selling rate and $3,630 rounded total using billed SF',()=>{
  const q=worksheet(),before=structuredClone(q);
  const plan=planAreaSellingRate(q,'kitchen',.25);
  expect(plan.rate).toBeCloseTo(164.9626818,3);
  expect(plan.quoteTotal).toBe(3630);
  expect(plan.billedSf).toBe(22);
  expect(plan.quote?.sections).toBe(q.sections);
  expect(plan.quote?.lines[0].quantitySource).toBe(q.lines[0].quantitySource);
  expect(q).toEqual(before);
 });
 it('keeps fixed and multiplier rows, frozen quotes and incomplete estimates out of the apply path',()=>{
  for(const mode of ['direct','slab-multiplier'] as const){
   const q=worksheet();
   q.lines[0].pricingMode=mode;
   expect(planAreaSellingRate(q,'kitchen',.25).quote).toBeUndefined();
  }
  const q=worksheet();
  expect(planAreaSellingRate({...q,status:'Sent'},'kitchen',.25).quote).toBeUndefined();
  expect(planAreaSellingRate(q,'kitchen',1).quote).toBeUndefined();
  delete q.sections[0].scope?.installCostRateSf;
  expect(planAreaSellingRate(q,'kitchen',.25).reason).toContain('costs');
 });
 it('applies only the current preview in one undo step and retains recorded tax and other work',()=>{
  const original=useQuoteStore.getState(),auth=useAuthStore.getState(),storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,
   setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
  try{
   useAuthStore.setState({mode:'local',ready:true,organizationId:null,user:null});
   const q=worksheet();
   const tax={...q.lines[0],id:'tax',kind:'tax' as const,pricingMode:'direct' as const,quantitySource:undefined,amount:200};
   q.lines.push(tax);
   useQuoteStore.setState({quotes:[q],activeQuoteId:q.id,hydrated:true,undoStacks:{},redoStacks:{}});
   const store=useQuoteStore.getState();
   expect(store.applyAreaSellingRate(q.id,'kitchen',.25,{...q})).toBe(false);
   expect(store.applyAreaSellingRate(q.id,'kitchen',.25,q)).toBe(true);
   expect(useQuoteStore.getState().quotes[0].lines.find(line=>line.id==='tax')).toBe(tax);
   expect(quoteTotal(useQuoteStore.getState().quotes[0])).toBe(3830);
   expect(useQuoteStore.getState().undoStacks[q.id]).toHaveLength(1);
   store.undoQuote(q.id);
   expect(quoteTotal(useQuoteStore.getState().quotes[0])).toBe(1300);
  }finally{
   useQuoteStore.setState(original);useAuthStore.setState(auth);vi.unstubAllGlobals();
  }
 });
});


describe('quote-wide countertop rate preview',()=>{
 const fixture=()=>{
  const q=quote(),first=q.sections[0];
  q.sections.push({...first,id:'vanity',title:'Vanity',scope:{...first.scope,targetMargin:.20}});
  q.lines.push({...q.lines[0],id:'vanity-surface',sectionId:'vanity',
   quantitySource:{...q.lines[0].quantitySource!,sectionId:'vanity'}},
   {id:'recorded-tax',kind:'tax',description:'Tax',pricingMode:'direct',amount:20,
    includeInTotal:true,customerVisible:true});
  return withPriceRounding(q,undefined,25,'project-round');
 };
 const ids=['kitchen','vanity'];
 const settings={defaultMargin:.25,categories:{material:.50,install:0}};
 it('uses category overrides, then saved Area margins, then the quote default',()=>{
  const q=fixture();
  const plan=planQuoteSellingRates(q,ids,settings);
  expect(plan.areas.map(area=>[area.areaId,area.margin,area.rate]))
   .toEqual([['kitchen',.25,26],['vanity',.20,25.75]]);
  expect(plan.changedCount).toBe(2);
  expect(plan.quoteTotal).toBe(550);
  const onlyVanity=planQuoteSellingRates(q,['vanity'],settings);
  expect(onlyVanity.quote.lines[0]).toBe(q.lines[0]);
  expect(quoteTotal(onlyVanity.quote)).toBe(800);
  expect(plan.quote.lines.find(line=>line.id==='recorded-tax')).toBe(q.lines.find(line=>line.id==='recorded-tax'));
  expect(quoteTotal(q)).toBe(1025);
 });
 it('rejects duplicates, unknown Areas, invalid targets and mixed eligible selections atomically',()=>{
  const q=fixture();
  for(const selection of [['kitchen','kitchen'],['vanity','missing']])
   expect(planQuoteSellingRates(q,selection,settings).quote).toBe(q);
  expect(planQuoteSellingRates(q,ids,{...settings,categories:{material:1}}).quote).toBe(q);
  q.lines[1].pricingMode='direct';
  const plan=planQuoteSellingRates(q,ids,settings);
  expect(plan.areas[0].rate).toBe(26);
  expect(plan.areas[1].reason).toMatch(/square-foot/);
  expect(plan.quote).toBe(q);
 });
 it('saves all selected rates under one undo entry and rejects a stale or repeated apply',()=>{
  const original=useQuoteStore.getState(),auth=useAuthStore.getState(),storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,
   setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
  try{
   useAuthStore.setState({mode:'local',ready:true,organizationId:null,user:null});
   const q=fixture();
   useQuoteStore.setState({quotes:[q],activeQuoteId:q.id,hydrated:true,undoStacks:{},redoStacks:{}});
   const store=useQuoteStore.getState();
   expect(store.applyQuoteSellingRates(q.id,ids,settings,{...q})).toBe(false);
   expect(store.applyQuoteSellingRates(q.id,ids,settings,q)).toBe(true);
   const applied=useQuoteStore.getState().quotes[0];
   expect(applied.lines.slice(0,2).map(line=>line.rate)).toEqual([26,25.75]);
   expect(store.applyQuoteSellingRates(q.id,ids,settings,applied)).toBe(false);
   expect(useQuoteStore.getState().undoStacks[q.id]).toHaveLength(1);
   store.undoQuote(q.id);
   expect(useQuoteStore.getState().quotes[0]).toEqual({...q,updatedAt:expect.any(String)});
  }finally{
   useQuoteStore.setState(original);useAuthStore.setState(auth);vi.unstubAllGlobals();
  }
 });
});
