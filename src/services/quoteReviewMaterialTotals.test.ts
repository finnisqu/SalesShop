import {describe,expect,it} from 'vitest';
import type {Quote,QuoteSection,QuoteMaterialCostSnapshot} from '../types/quote';
import {createQuoteSlabPool} from './quoteSharedSlabs';
import {projectAreaCost} from './quoteAreaCost';
import {applyReviewCostEdits} from './quoteReviewCostEditing';
import {quoteReviewMaterialTotals} from './quoteReviewMaterialTotals';

const snapshot:QuoteMaterialCostSnapshot={
 capturedAt:'2026-12-07',materialId:'quartz',materialName:'White Quartz',materialType:'Quartz',
 stockProgram:false,variantId:'polished',variantLabel:'3 cm polished',formatKind:'slab',supplier:'Supplier A',
};
const area=(id:string,sf:number,changes:Partial<QuoteMaterialCostSnapshot>={}):QuoteSection=>({
 id,title:id,customerVisible:true,customerDisplayMode:'detail',
 scope:{takeoffMaterial:'White Quartz',takeoffMaterialReference:{
  materialId:'quartz',variantId:'polished',stockProgram:false,pricingSource:'manual-line-rate',
  snapshot:{...snapshot,...changes},
 },takeoffPieces:[{id,name:id,count:1,lengthIn:sf*12,widthIn:12,
  backsplash:false,leftSplash:false,rightSplash:false}]},
});
const now='2026-12-07';
const quote=(...sections:QuoteSection[]):Quote=>({id:'draft',quoteNumber:'DRAFT-1',status:'Draft',
 documentType:'quote',originalQuoteDate:now,quoteDate:now,revision:0,title:'Sample Quote',
 sections,lines:[],customerColumns:{quantity:true,rate:true,lineAmount:true},customerNotes:'',
 internalNotes:'',history:[],createdAt:now,updatedAt:now});
const makeSized=(section:QuoteSection)=>{
 section.scope!.slabCostOverride=600;
 section.scope!.slabAreaOverrideSf=80;
 return section;
};

describe('pricing review material totals',()=>{
 it('counts one explicit pool once without changing the draft',()=>{
  const input=quote(area('kitchen',40),area('vanity',12));
  input.slabPools=[createQuoteSlabPool(input,['kitchen','vanity'],{
   label:'Combined',id:'local-pool',slabAreaSf:80,slabCost:600,yield:.65,
  })!];
  const before=JSON.stringify(input);
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {label:'White Quartz',measuredSf:52,knownSlabs:1,missingSlabAreas:0,areas:2,knownBuyingCost:600,missingBuyingAreas:0,undatedAreas:2},
  ]);
  expect(JSON.stringify(input)).toBe(before);
 });
 it('uses the same automatically shared buying estimate as area cost',()=>{
  const input=quote(makeSized(area('kitchen',40)),makeSized(area('vanity',12)));
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {measuredSf:52,knownSlabs:1,missingSlabAreas:0},
  ]);
 });
 it('reconciles a captured SF-priced slab, a thickness change and a saved fractional override',()=>{
  const captured:Partial<QuoteMaterialCostSnapshot>={
   lengthIn:130,widthIn:65,costPerSf:39,thickness:'3 cm',purchaseOptionId:'standard',
   sourceEffectiveDate:'2026-01-01',
  };
  const draft=quote(area('kitchen',20,captured),area('bath',10,captured));
  const saved=JSON.stringify(draft);
  const oneSlabCost=2288.54;
  expect(quoteReviewMaterialTotals(draft)).toMatchObject([
   {knownSlabs:1,knownBuyingCost:oneSlabCost,priceDates:['2026-01-01']},
  ]);
  const projections=draft.sections.map(section=>projectAreaCost(draft,section));
  expect(projections.reduce((total,projection)=>total+projection.purchasedSf!,0)).toBeCloseTo(130*65/144);
  expect(projections.reduce((total,projection)=>total+projection.materialCost!,0)).toBeCloseTo(oneSlabCost);

  const differentThickness=JSON.parse(saved) as Quote;
  differentThickness.sections[1].scope!.takeoffMaterialReference!.snapshot!.thickness='2 cm';
  expect(quoteReviewMaterialTotals(differentThickness)).toMatchObject([
   {knownSlabs:1,knownBuyingCost:oneSlabCost},{knownSlabs:1,knownBuyingCost:oneSlabCost},
  ]);

  const adjusted=applyReviewCostEdits(draft,'bath',[{key:'scope:slabPurchaseQuantityOverride',value:.5}])!;
  const reloaded=JSON.parse(JSON.stringify(adjusted)) as Quote;
  expect(quoteReviewMaterialTotals(reloaded)).toMatchObject([{knownSlabs:1.5,knownBuyingCost:3432.81}]);
  expect(projectAreaCost(reloaded,reloaded.sections[1]).purchaseSlabs).toBe(.5);
  const restored=applyReviewCostEdits(reloaded,'bath',[{key:'scope:slabPurchaseQuantityOverride',value:undefined}])!;
  expect(quoteReviewMaterialTotals(restored)).toEqual(quoteReviewMaterialTotals(draft));
  expect(JSON.stringify(draft)).toBe(saved);
 });
 it('shows differing recorded price dates and does not infer missing cost as zero',()=>{
  const input=quote(makeSized(area('kitchen',40,{sourceEffectiveDate:'2026-01-01'})),
   area('vanity',12,{sourceEffectiveDate:'2024-03-10'}));
  expect(quoteReviewMaterialTotals(input)).toMatchObject([{knownBuyingCost:600,missingBuyingAreas:1,
   priceDates:['2024-03-10','2026-01-01'],undatedAreas:0}]);
 });
 it('keeps purchase options and variants separate, and reflects physical overrides rather than whole sell units',()=>{
  const standard=makeSized(area('kitchen',40,{purchaseOptionId:'std',purchaseOptionLabel:'Standard'}));
  standard.scope!.slabCountOverride=5;
  standard.scope!.slabPurchaseQuantityOverride=1.5;
  const jumbo=area('vanity',9,{purchaseOptionId:'jumbo',purchaseOptionLabel:'Jumbo'});
  const honed=makeSized(area('laundry',18,{variantId:'honed',variantLabel:'Honed'}));
  const input=quote(standard,jumbo,honed);
  expect(quoteReviewMaterialTotals(input)).toEqual(expect.arrayContaining([
   expect.objectContaining({detail:expect.stringContaining('Standard'),knownSlabs:1.5,measuredSf:40}),
   expect.objectContaining({detail:expect.stringContaining('Jumbo'),knownSlabs:0,measuredSf:9,
    missingSlabAreas:1,issue:'missing-count'}),
   expect.objectContaining({detail:expect.stringContaining('Honed'),knownSlabs:1,measuredSf:18}),
  ]));
  expect(quoteReviewMaterialTotals(input)).toHaveLength(3);
 });
 it('combines free-text display labels without treating them as a shared purchase',()=>{
  const sections=[makeSized(area('first',30)),makeSized(area('second',10)),area('third',2)];
  sections.forEach(section=>delete section.scope!.takeoffMaterialReference);
  sections[1].scope!.takeoffMaterial='  white   quartz  ';
  const input=quote(...sections);
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {label:'White Quartz',measuredSf:42,knownSlabs:2,missingSlabAreas:1,areas:3,issue:'missing-count'},
  ]);
 });
 it('counts General takeoffs and shows unassigned material, but ignores excluded pieces',()=>{
  const unassigned=area('general',25);
  unassigned.title='General Takeoffs';
  delete unassigned.scope!.takeoffMaterial;
  delete unassigned.scope!.takeoffMaterialReference;
  const excluded=area('excluded',60);
  excluded.scope!.takeoffPieces![0].excludedFromQuote=true;
  excluded.scope!.countertopSf=60;
  expect(quoteReviewMaterialTotals(quote(unassigned,excluded))).toMatchObject([
   {label:'No material selected',measuredSf:25,knownSlabs:0,missingSlabAreas:1,issue:'unassigned'},
  ]);
 });
 it('preserves an invalid explicit pool as incomplete rather than counting both areas independently',()=>{
  const input=quote(makeSized(area('kitchen',40)),makeSized(area('vanity',12)));
  input.slabPools=[createQuoteSlabPool(input,['kitchen','vanity'],{
   label:'Combined',id:'local-pool',slabAreaSf:80,slabCost:600,yield:.65,
  })!];
  input.slabPools[0].slabAreaSf=0;
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {measuredSf:52,knownSlabs:0,missingSlabAreas:2,issue:'invalid-pool'},
  ]);
 });
 it('reports half-slab units distinctly from full slabs',()=>{
  const input=quote(makeSized(area('bath',20,{formatKind:'half-slab'})));
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {measuredSf:20,knownSlabs:1,missingSlabAreas:0,nonSlabAreas:0,halfSlab:true},
  ]);
 });
 it('does not invent slabs for a cut-to-size purchase format',()=>{
  const input=quote(makeSized(area('bath',20,{formatKind:'sheet'})));
  expect(quoteReviewMaterialTotals(input)).toMatchObject([
   {measuredSf:20,knownSlabs:0,missingSlabAreas:0,nonSlabAreas:1},
  ]);
 });
});
