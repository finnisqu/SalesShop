import {describe,it,expect} from 'vitest';
import {quoteTotal,type Quote} from '../types/quote';
import {projectAreaCost} from './quoteAreaCost';
import {BASELINE_PRODUCTION_RATES,planQuoteProductionBaseline} from './quoteProductionBaseline';
import {quotePricingScenarios} from './quotePricingScenarios';

const fixture=():Quote=>({
 id:'qc',quoteNumber:'Q1',documentType:'quote',originalQuoteDate:'2026-12-07',
 quoteDate:'2026-12-07',revision:0,status:'Draft',title:'Pricing QC',history:[],customerNotes:'',internalNotes:'',
 createdAt:'2026-12-07',updatedAt:'2026-12-07',
 customerColumns:{quantity:true,rate:true,lineAmount:true},
 sections:[{id:'k',title:'Kitchen',customerVisible:true,scope:{
  takeoffPieces:[{id:'top',name:'Top',lengthIn:72,widthIn:24,count:1}],countertopSf:100,
  takeoffMaterial:'Quartz',slabAreaOverrideSf:25,slabCostOverride:50,slabCountOverride:1,
 }}],
 lines:[{id:'live',sectionId:'k',kind:'material',description:'Countertops',pricingMode:'quantity-rate',
  quantity:12,rate:44,internalCost:100,customerVisible:true,includeInTotal:true,
  quantitySource:{kind:'area-scope',field:'countertopSf',sectionId:'k',syncMode:'live',
   capturedValue:12,appliedAt:'2026-12-07'}}],
});

describe('private production baseline',()=>{
 it('fills blank production rates and derives 30% target and current estimated margin without changing any sell line',()=>{
  const quote=fixture(),before=JSON.stringify(quote);
  expect(quotePricingScenarios(quote).current.margin).toBeUndefined();
  const plan=planQuoteProductionBaseline(quote,BASELINE_PRODUCTION_RATES)!;
  expect(plan).toMatchObject({areaCount:1,shopCount:1,installCount:1});
  expect(plan.quote.lines).toBe(quote.lines);
  expect(JSON.stringify(quote)).toBe(before);
  expect(quoteTotal(plan.quote)).toBe(528);
  const p=projectAreaCost(plan.quote,plan.quote.sections[0]);
  expect(p).toMatchObject({measuredSf:12,shopCost:174,installCost:60,materialCost:100});
  const result=quotePricingScenarios(plan.quote);
  expect(result).toMatchObject({knownCosts:334,complete:true,
   current:{price:528,profit:194,margin:36.7},target:{price:477.15}});
 });
 it('preserves existing overrides (including zero), fills manual SF only when measurable, and skips General and excluded work',()=>{
  const q=fixture();
  q.sections[0].scope!.shopCostOverride=0;
  q.sections[0].scope!.installCostRateSf=6;
  q.sections.push(
   {id:'m',title:'Manual',customerVisible:true,scope:{countertopSf:20,shopCostRateSf:12}},
   {id:'g',title:'General Takeoffs',customerVisible:true,scope:{countertopSf:10}},
   {id:'n',title:'No measure',customerVisible:true,scope:{}},
   {id:'e',title:'Excluded',customerVisible:true,scope:{countertopSf:90,takeoffPieces:[
    {id:'e',name:'Excluded',lengthIn:72,widthIn:24,count:1,excludedFromQuote:true}]}}
  );
  const p=planQuoteProductionBaseline(q,BASELINE_PRODUCTION_RATES)!;
  expect(p).toMatchObject({areaCount:1,shopCount:0,installCount:1});
  expect(p.quote.sections[1].scope).toMatchObject({shopCostRateSf:12,installCostRateSf:5});
  for(const i of [0,2,3,4])expect(p.quote.sections[i]).toBe(q.sections[i]);
  expect(planQuoteProductionBaseline(p.quote,BASELINE_PRODUCTION_RATES)?.quote).toBe(p.quote);
 });
 it('does not infer material or specialty costs and rejects invalid input and schedules',()=>{
  const quote=fixture();
  delete quote.lines[0].internalCost;
  delete quote.sections[0].scope?.slabCostOverride;
  const trial=planQuoteProductionBaseline(quote,BASELINE_PRODUCTION_RATES)!;
  expect(quotePricingScenarios(trial.quote).missing).toEqual(['Kitchen: Material buying cost']);
  expect(quotePricingScenarios(trial.quote).current.margin).toBeUndefined();
  expect(planQuoteProductionBaseline(quote,{shop:-1,install:4})).toBeNull();
  expect(planQuoteProductionBaseline(quote,{shop:1,install:NaN})).toBeNull();
  expect(planQuoteProductionBaseline({...quote,documentType:'pricing-schedule'},BASELINE_PRODUCTION_RATES)).toBeNull();
 });
});
