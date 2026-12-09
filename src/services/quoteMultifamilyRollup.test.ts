import {describe,expect,it} from 'vitest';
import type {Quote,QuoteLine} from '../types/quote';
import {quoteTotal} from '../types/quote';
import {multifamilyRollup} from './quoteMultifamilyRollup';

const at='2026-12-08T13:46:00Z';
function fixture(rate:number,perUnitSf:number):Quote{
 const areaId='test-area';
 const charge=(id:string,values:Partial<QuoteLine>):QuoteLine=>({
  id,kind:'item',description:'Synthetic '+id,customerVisible:true,includeInTotal:true,
  pricingMode:'direct',...values,
 });
 return {
  id:'test-quote',quoteNumber:'Q-QC',documentType:'quote',status:'Draft',
  title:'Synthetic floor estimate',revision:0,quoteDate:'2026-12-08',originalQuoteDate:'2026-12-08',
  customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'',history:[],
  sections:[{id:areaId,title:'Kitchen',customerVisible:true,scope:{
   takeoffLayout:{id:'layout',name:'Unit A',quantity:3,occurrences:[
    {building:'A',floor:'1',units:1},{building:'A',floor:'2',units:2},
   ]},
   takeoffPieces:[{id:'piece',name:'Top',quantityBasis:'per-unit',count:3,lengthIn:perUnitSf*12,widthIn:12}],
  }}],
  lines:[
   charge('tops',{kind:'material',sectionId:areaId,pricingMode:'quantity-rate',quantity:perUnitSf*3,rate,
    quantitySource:{kind:'area-scope',syncMode:'live',sectionId:areaId,field:'countertopSf',capturedValue:perUnitSf*3,appliedAt:at}}),
   charge('per-job',{sectionId:areaId,amount:17.5}),
   charge('outside',{amount:10.03}),
  ],
  createdAt:at,updatedAt:at,
 };
}
describe('multifamily preview reconciles to the current selling total',()=>{
 it('does not multiply a cents-rounded display average when no billing change is selected',()=>{
  const quote=fixture(10.001,10/3),before=structuredClone(quote);
  const report=multifamilyRollup(quote);
  expect(report.layouts[0]).toMatchObject({sellingPerUnit:33.34,unitRoundedSelling:117.51,fixedSelling:17.50});
  expect(report).toMatchObject({currentQuoteTotal:127.54,unitRoundedQuoteTotal:127.54,previewDifference:0,outsideLayoutSelling:10.03});
  expect(report.buildings[0].floors.map(row=>row.selling)).toEqual([33.34,66.67]);
  expect(report.unassigned.selling).toBe(17.50);
  expect(quote).toEqual(before);
 });
 it('changes only the preview if SF or whole-dollar rounding is chosen',()=>{
  const quote=fixture(4.775,2.5);
  expect(quoteTotal(quote)).toBe(63.34);
  expect(multifamilyRollup(quote,{roundUnitSf:true})).toMatchObject({
   currentQuoteTotal:63.34,unitRoundedQuoteTotal:70.50,previewDifference:7.16,
  });
  expect(multifamilyRollup(quote,{roundUnitDollars:true})).toMatchObject({
   currentQuoteTotal:63.34,unitRoundedQuoteTotal:63.53,previewDifference:.19,
  });
  expect(multifamilyRollup(quote,{roundUnitSf:true,roundUnitDollars:true})).toMatchObject({
   currentQuoteTotal:63.34,unitRoundedQuoteTotal:72.53,previewDifference:9.19,
  });
  expect(quoteTotal(quote)).toBe(63.34);
 });
});
