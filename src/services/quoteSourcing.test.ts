import {describe,expect,it,vi} from 'vitest';
import {quoteTotal,type Quote,type QuoteSourcingOffer,type QuoteSourcingOption} from '../types/quote';
import {auditQuoteDraft} from './quoteDraftAudit';
import {createQuoteRevisionSnapshot} from './quoteIntegrity';
import {compareSourcingOptions,planSourcingOption,writeQuoteSourcing} from './quoteSourcing';
import {sourcingNeedsRefresh,sourcingState,sourcingStateLine} from './quoteSourcingState';
import {customerReceiptLines,customerReceiptSections} from './quoteCustomerReceipt';
import {historicalCustomerQuote} from './quoteRevisionView';
import {copySalesDocument} from './quoteDocumentCopy';
import {createQuoteSlabPool} from './quoteSharedSlabs';
import {quoteCloudLineMetadata,quoteCloudLineReference} from './quoteCloudLineMetadata';
import {quoteReviewMaterialTotals} from './quoteReviewMaterialTotals';
import {quoteEstimateOverview} from './quoteEstimateOverview';
import {writeProjectCost} from './quoteProjectCosts';
import {useQuoteStore} from '../store/quoteStore';
import {useAuthStore} from '../store/authStore';

const today='2026-12-08T12:00:00Z';
function fixture():Quote{
 return {id:'q',quoteNumber:'DRAFT-q',title:'Countertops',createdAt:today,updatedAt:today,quoteDate:'2026-12-08',
  originalQuoteDate:'2026-12-08',status:'Draft',documentType:'quote',revision:0,history:[],internalNotes:'',customerNotes:'',
  customerColumns:{quantity:true,rate:true,lineAmount:true},
  sections:[32,20].map((sf,index)=>({
   id:'area-'+index,title:'Area '+(index+1),customerVisible:true,
   scope:{countertopSf:sf,takeoffPieces:[{id:'piece-'+index,name:'Top',count:1,lengthIn:sf*12,widthIn:12}],
    takeoffMaterial:'Original stone',slabAreaOverrideSf:80,slabCostOverride:500,shopCostOverride:20,installCostOverride:30,
    takeoffMaterialReference:{stockProgram:false,pricingSource:'manual-line-rate',materialId:'catalog-stone'}},
  })),
  lines:[0,1].map(index=>({id:'sell-'+index,sectionId:'area-'+index,kind:'material',description:'Countertops',
   pricingMode:'direct',amount:1500,customerVisible:true,includeInTotal:true})),
 };
}
const offer=(patch:Partial<QuoteSourcingOffer>={}):QuoteSourcingOffer=>({
 id:'offer',supplier:'Private supplier',reference:'PRIVATE BID',priceDate:'2026-12-01',areaIds:['area-0','area-1'],
 basis:'slab',cost:600,slabSf:80,yieldPercent:65,freight:100,tariffPercent:10,...patch,
});
const option=(patch:Partial<QuoteSourcingOption>={}):QuoteSourcingOption=>({
 id:'domestic',name:'Domestic quote',method:'domestic',offers:[offer()],targetMarginPercent:30,...patch,
});
const save=(quote:Quote,option:QuoteSourcingOption)=>writeQuoteSourcing(quote,{kind:'save',option},today,()=> 'private-options')!;
const apply=(quote:Quote,id='domestic')=>writeQuoteSourcing(quote,{kind:'select',id},today)!;

describe('supplier sourcing alternatives',()=>{
 it('replaces private pooled buying and landed expenses once across the same geometry',()=>{
  const original=fixture();
  const pool=createQuoteSlabPool(original,['area-0','area-1'],{id:'baseline-pool',label:'Original pool',slabAreaSf:80,slabCost:500,yield:.65})!;
  original.slabPools=[pool];
  const baseline=writeProjectCost(original,undefined,
   {name:'Old freight',category:'freight',basis:'flat',status:'estimated',cost:300},()=> 'old-freight')!;
  const saved=save(baseline,option());
  const comparison=compareSourcingOptions(saved);
  expect(comparison.baseline.knownCost).toBe(900);
  expect(comparison.options[0]).toMatchObject({estimate:{knownCost:860,total:3000,complete:true},freight:100,tariff:60,measuredSf:52,targetSell:1228.57});
  expect(sourcingState(saved)?.selected).toBeUndefined();
  const selected=apply(saved);
  const estimate=quoteEstimateOverview(selected);
  expect(estimate).toMatchObject({knownCost:860,material:600,shop:40,install:60,otherCosts:160});
  expect(quoteReviewMaterialTotals(selected)).toMatchObject([{label:'Private supplier',knownSlabs:1,knownBuyingCost:600,priceDates:['2026-12-01']}]);
  expect(selected.sections[0].scope?.takeoffPieces).toBe(baseline.sections[0].scope?.takeoffPieces);
  expect(selected.slabPools).toBe(baseline.slabPools);
  expect(selected.lines.filter(line=>line.customerVisible)).toEqual(baseline.lines.filter(line=>line.customerVisible));
  const restored=writeQuoteSourcing(selected,{kind:'original'},today)!;
  expect(quoteEstimateOverview(restored).knownCost).toBe(900);
  expect(restored.sections.map(area=>area.scope?.sourcingAward)).toEqual([undefined,undefined]);
  expect(quoteTotal(restored)).toBe(quoteTotal(baseline));
 });
 it('replaces categorized freight costs on billed rows while retaining their selling amounts',()=>{
  const q=fixture();
  q.lines.push({id:'freight',sectionId:'area-1',kind:'item',description:'Freight',costCategory:'freight',
   pricingMode:'direct',amount:150,internalCost:70,customerVisible:true,includeInTotal:true});
  q.lines.push({id:'tariff',kind:'item',description:'Tariff',costCategory:'tariff',
   pricingMode:'direct',amount:90,internalCost:40,customerVisible:true,includeInTotal:true});
  const plan=apply(save(q,option()));
  expect(quoteEstimateOverview(plan)).toMatchObject({knownCost:860,otherCosts:160,total:3240,complete:true});
  expect(quoteTotal(plan)).toBe(quoteTotal(q));
  expect(plan.lines.slice(0,4)).toEqual(q.lines);
 });
 it('checks scope partitions, quantities, dates and multiple offer bases',()=>{
  const q=fixture();
  for(const offers of [[offer({areaIds:['area-0']})],
   [offer(),offer({id:'overlap',areaIds:['area-1']})],[offer({purchaseUnits:.5})],[offer({priceDate:'2026-02-30'})]]){
   expect(planSourcingOption(q,option({offers}),today)).toHaveProperty('reason');
  }
  const mixed=option({offers:[
   offer({id:'A',areaIds:['area-0'],basis:'lot',cost:250,tariffPercent:0,freight:20}),
   offer({id:'B',areaIds:['area-1'],basis:'measured-sf',cost:10,tariffPercent:10,freight:25,fabricationPerSf:2}),
  ]});
  const selected=apply(save(q,mixed));
  expect(quoteEstimateOverview(selected)).toMatchObject({material:450,shop:60,install:60,otherCosts:65,knownCost:635});
  expect(selected.sections.map(area=>area.scope?.sourcingAward?.offerId)).toEqual(['A','B']);
 });
 it('validates the roadmap benchmark totals using anonymized historical cost and margin inputs',()=>{
  const q=fixture();
  q.sections.forEach((area,index)=>{
   area.scope={countertopSf:index===0?10000:5485.690972,shopCostOverride:0,installCostOverride:0};
  });
  const domestic=option({offers:[offer({basis:'lot',cost:350000,freight:18898,tariffPercent:0})],
   targetMarginPercent:(1-368898/501512)*100});
  const importBid=option({id:'import',name:'Imported cut-to-size',method:'cut-to-size',
   offers:[offer({basis:'lot',cost:500000,freight:16807,tariffPercent:20})],targetMarginPercent:(1-616807/904955)*100});
  const comparison=compareSourcingOptions(save(save(q,domestic),importBid));
  expect(comparison.options.map(row=>[row.estimate?.knownCost,row.targetSell,row.measuredSf])).toEqual([
   [368898,501512,15485.690972],[616807,904955,15485.690972],
  ]);
 });
 it('blocks stale geometry from issue, remaps copied scope, and retains the frozen private offer away from customer receipt',()=>{
  const q=fixture(),selected=apply(save(q,option()));
  expect(sourcingNeedsRefresh(selected)).toBe(false);
  const changed=structuredClone(selected);
  const piece=changed.sections[0].scope!.takeoffPieces![0];
  piece.lengthIn=piece.lengthIn!-12;
  expect(quoteEstimateOverview(changed).complete).toBe(false);
  expect(auditQuoteDraft(changed).blockers.some(finding=>finding.id==='quote:sourcing-stale')).toBe(true);
  expect(sourcingNeedsRefresh(apply(changed))).toBe(false);
  const reversed=structuredClone(selected);
  reversed.sections.reverse();
  expect(sourcingNeedsRefresh(reversed)).toBe(false);
  const snapshot=createQuoteRevisionSnapshot(selected,today,'Sent');
  const original=writeQuoteSourcing(selected,{kind:'original'},today)!;
  const historic=historicalCustomerQuote(original,snapshot);
  expect(sourcingState(historic)?.selected?.option.name).toBe('Domestic quote');
  expect(quoteEstimateOverview(historic).knownCost).toBe(860);
  expect(writeQuoteSourcing(historic,{kind:'original'},today)).toBeNull();
  const publicPayload=JSON.stringify([customerReceiptLines(historic.lines,historic.sections),customerReceiptSections(historic.sections)]);
  expect(publicPayload).not.toContain('PRIVATE BID');
  expect(publicPayload).not.toContain('sourcingAward');
  const copy=copySalesDocument(selected,{...q,id:'copy'});
  expect(sourcingState(copy)?.selected).toBeUndefined();
  expect(sourcingState(copy)?.options[0].offers[0].areaIds).toEqual(copy.sections.map(area=>area.id));
  expect(copy.sections.every(area=>!area.scope?.sourcingAward)).toBe(true);
  const marker=sourcingStateLine(selected)!;
  expect(quoteCloudLineMetadata(JSON.parse(JSON.stringify(quoteCloudLineReference(marker)))).rateReference)
   .toMatchObject({estimate:{sourcing:sourcingState(selected)}});
 });
 it('saves and applies through the draft store and reverses selection in one undo step',()=>{
  const original=useQuoteStore.getState(),auth=useAuthStore.getState(),storage=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>storage.get(key)??null,
   setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)});
  try{
   useAuthStore.setState({mode:'local',ready:true,organizationId:null,user:null});
   const q=fixture();
   useQuoteStore.setState({quotes:[q],activeQuoteId:q.id,hydrated:true,undoStacks:{},redoStacks:{}});
   const store=useQuoteStore.getState();
   expect(store.saveQuoteSourcing(q.id,{kind:'save',option:option()},q)).toBe(true);
   const saved=useQuoteStore.getState().quotes[0];
   expect(store.saveQuoteSourcing(q.id,{kind:'select',id:'domestic'},q)).toBe(false);
   expect(store.saveQuoteSourcing(q.id,{kind:'select',id:'domestic'},saved)).toBe(true);
   expect(sourcingState(useQuoteStore.getState().quotes[0])?.selected?.option.id).toBe('domestic');
   store.undoQuote(q.id);
   expect(sourcingState(useQuoteStore.getState().quotes[0])?.selected).toBeUndefined();
   expect(sourcingState(useQuoteStore.getState().quotes[0])?.options).toHaveLength(1);
  }finally{
   useQuoteStore.setState(original);useAuthStore.setState(auth);vi.unstubAllGlobals();
  }
 });
});
