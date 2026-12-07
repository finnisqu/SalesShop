import {describe,expect,it} from 'vitest';
import {quoteTotal,type Quote,type QuoteLineMaterialReference} from '../types/quote';
import {applyQuoteAreaMaterials} from './quoteBulkAreaMaterials';

const oldRef:QuoteLineMaterialReference={materialId:'stone-old',variantId:'old-20',
 stockProgram:true,pricingSource:'manual-line-rate',sourceCostPerSf:21};
const nextRef:QuoteLineMaterialReference={materialId:'stone-new',variantId:'polished-30',
 purchaseOptionId:'special-program',stockProgram:true,pricingSource:'manual-line-rate',sourceCostPerSf:32};
function fixture():Quote {
 const areas=[['k','Kitchen'],['b','Bath'],['d','Den'],['g','General Takeoffs']] as const;
 const quote:Quote={
  id:'quote',quoteNumber:'Q1',originalQuoteDate:'2026-12-07',quoteDate:'2026-12-07',
  revision:0,documentType:'quote',status:'Draft',title:'Bulk QC',customerNotes:'',internalNotes:'',
  customerColumns:{quantity:true,rate:true,lineAmount:true},history:[],createdAt:'2026-12-07',
  updatedAt:'2026-12-07',projectMaterials:[],
  sections:areas.map(([id,title])=>({id,title,customerVisible:true,scope:{
   takeoffMaterial:'Original '+title,takeoffMaterialReference:oldRef,
   takeoffPieces:[{id:'p-'+id,name:'Top',count:1,lengthIn:72,widthIn:24}],
   takeoffSinks:[{id:'s-'+id,name:'Sink',category:'kitchen',count:1,includeInPricing:false}]}})),
  lines:areas.flatMap(([id,title],i)=>[
   {id:'live-'+id,sectionId:id,description:'Original '+title,kind:'material',pricingMode:'quantity-rate',
    rate:54+i,quantity:12,includeInTotal:true,customerVisible:true,materialReference:oldRef,
    quantitySource:{kind:'area-scope',field:'countertopSf',syncMode:'live',sectionId:id,capturedValue:12,appliedAt:'2026-12-07'}},
   {id:'manual-'+id,sectionId:id,description:'Manually priced stone',kind:'material',pricingMode:'direct',amount:300,
    includeInTotal:true,customerVisible:true,materialReference:oldRef},
  ]),
 };
 return quote;
}

describe('bulk Area material edit',()=>{
 it('shares the exact material variant/program across only checked Areas and never changes the price or measurements',()=>{
  const before=fixture();
  const {quote:after,count}=applyQuoteAreaMaterials(before,['k','b'],{kind:'assign',label:' White Quartz ',reference:nextRef})!;
  expect(count).toBe(2);
  for(const [i,id] of ['k','b'].entries()){
   expect(after.sections[i].scope?.takeoffMaterial).toBe('White Quartz');
   expect(after.sections[i].scope?.takeoffMaterialReference).toEqual(nextRef);
   expect(after.sections[i].scope?.takeoffPieces).toBe(before.sections[i].scope?.takeoffPieces);
   expect(after.sections[i].scope?.takeoffSinks).toBe(before.sections[i].scope?.takeoffSinks);
   expect(after.lines.find(l=>l.id==='live-'+id)).toMatchObject({rate:54+i,quantity:12,materialReference:nextRef});
   expect(after.lines.find(l=>l.id==='manual-'+id)).toBe(before.lines.find(l=>l.id==='manual-'+id));
  }
  expect(after.sections[2]).toBe(before.sections[2]);
  expect(after.sections[3]).toBe(before.sections[3]);
  expect(quoteTotal(after)).toBe(quoteTotal(before));
  expect(after.projectMaterials).toMatchObject([{label:'White Quartz',reference:nextRef}]);
 });
 it('copies the saved reference without copying the source rate, and clears without removing manual lines or pinned references',()=>{
  const before=fixture();
  const copied=applyQuoteAreaMaterials(before,['b','d'],{kind:'copy',fromAreaId:'k'})!.quote;
  expect(copied.sections[1].scope).toMatchObject({takeoffMaterial:'Original Kitchen',takeoffMaterialReference:oldRef});
  expect(copied.lines.find(l=>l.id==='live-b')?.rate).toBe(55);
  const cleared=applyQuoteAreaMaterials(copied,['d'],{kind:'clear'})!.quote;
  expect(cleared.sections[2].scope).toMatchObject({takeoffMaterial:'',takeoffMaterialReference:undefined});
  expect(cleared.lines.find(l=>l.id==='live-d')).toMatchObject({kind:'item',rate:56,quantity:12});
  expect(cleared.lines.find(l=>l.id==='manual-d')).toBe(before.lines.find(l=>l.id==='manual-d'));
  expect(cleared.projectMaterials).toBe(copied.projectMaterials);
  expect(quoteTotal(cleared)).toBe(quoteTotal(before));
 });
 it('rejects final or archived quotes, pricing schedules, blank material, missing IDs, duplicate IDs and General',()=>{
  const quote=fixture(),edit={kind:'assign',label:'Quartz'} as const;
  for(const ids of [[],['k','bad'],['k','k'],['g']])expect(applyQuoteAreaMaterials(quote,ids,edit)).toBeNull();
  expect(applyQuoteAreaMaterials(quote,['k'],{kind:'assign',label:' '})).toBeNull();
  expect(applyQuoteAreaMaterials(quote,['k'],{kind:'copy',fromAreaId:'g'})).toBeNull();
  expect(applyQuoteAreaMaterials({...quote,status:'Sent'},['k'],edit)).toBeNull();
  expect(applyQuoteAreaMaterials({...quote,archivedAt:'2026-12-07'},['k'],edit)).toBeNull();
  expect(applyQuoteAreaMaterials({...quote,documentType:'pricing-schedule'},['k'],edit)).toBeNull();
 });
});
