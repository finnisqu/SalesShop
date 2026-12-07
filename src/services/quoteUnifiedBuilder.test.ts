import {describe,it,expect} from 'vitest';
import type {Quote,QuoteSection,QuoteLine} from '../types/quote';
import {quoteTotal} from '../types/quote';
import {newAreaTakeoffPiece,newTakeoffSink,needsManualTakeoffConfirmation,patchAreaFabricationDefaults,patchQuoteTakeoff} from './quoteTakeoffsLite';
import {applyQuoteScopeRowBatch} from './quoteScopeRowBatch';
import {applyAreaScopeQuantity} from './quoteAreaScope';
import {summarizeQuoteInternalPricing} from './quoteInternalPricing';
const make=(scope:QuoteSection['scope']={}):Quote=>({id:'q',status:'Draft',documentType:'quote',sections:[{id:'a',title:'Kitchen',customerVisible:true,scope}],lines:[]} as unknown as Quote);
describe('unified quick quote safeguards',()=>{
 it('sets future piece and sink counts from the layout and preserves existing manual footage',()=>{
  const q=make({countertopSf:42,takeoffLayout:{id:'l',name:'Type A',quantity:3}});
  const updated=patchAreaFabricationDefaults(q,'a',{edgeProfile:'Ogee',splashHeightIn:6});
  expect(needsManualTakeoffConfirmation(updated,updated.sections[0])).toBe(true);
  expect(updated.sections[0].scope?.countertopSf).toBe(42);
  expect(newAreaTakeoffPiece(updated.sections[0])).toMatchObject({count:3,edgeProfile:'Ogee',splashHeightIn:6});
  expect(newTakeoffSink(3).count).toBe(3);
 });
 it('applies selected defaults without rewriting independent edge heights or untouched pieces',()=>{
  const q=patchQuoteTakeoff(make(),'a',[
   {id:'p',name:'Top',count:1,lengthIn:48,widthIn:24,backsplash:true,splashHeightIn:4,splashEdgeHeightsIn:{back:7}},
   {id:'p2',name:'Island',count:1,lengthIn:60,widthIn:24,edgeProfile:'Flat'},
  ]);
  const result=patchAreaFabricationDefaults(q,'a',{edgeProfile:'Ogee',splashHeightIn:6},['p']);
  expect(result.sections[0].scope?.takeoffPieces?.[0]).toMatchObject({edgeProfile:'Ogee',splashHeightIn:6,splashEdgeHeightsIn:{back:7}});
  expect(result.sections[0].scope?.takeoffPieces?.[1]).toEqual(q.sections[0].scope?.takeoffPieces?.[1]);
  expect(result.sections[0].scope?.countertopSf).toBe(q.sections[0].scope?.countertopSf);
  expect(patchAreaFabricationDefaults(q,'a',{edgeProfile:'X',splashHeightIn:6},['missing'])).toBe(q);
 });
 it('linked miter rate follows geometry without changing the unit price',()=>{
  const piece={id:'p',name:'Island',count:2,lengthIn:48,widthIn:24,miterFront:true};
  const q=patchQuoteTakeoff(make(),'a',[piece]);
  const line={id:'m',kind:'rate',sectionId:'a',description:'Miter',pricingMode:'quantity-rate',rate:5,includeInTotal:true,customerVisible:true,...applyAreaScopeQuantity(q.sections[0],'miterInches')} as QuoteLine;
  const next=patchQuoteTakeoff({...q,lines:[line]},'a',[{...piece,lengthIn:60}]);
  expect(next.lines.find(l=>l.id==='m')).toMatchObject({quantity:120,rate:5});
  expect(quoteTotal(next)).toBe(600);
 });
 it('restoring an absorbed cost never makes it customer visible or billable',()=>{
  const line={id:'c',kind:'item',sectionId:'a',description:'Private fabrication',pricingMode:'none',internalOnlyCost:true,internalCost:80,includeInTotal:false,customerVisible:false} as QuoteLine;
  const next=applyQuoteScopeRowBatch({...make(),lines:[line]},[{kind:'line',id:'c',sectionId:'a'}],'restore');
  expect(next.lines[0]).toMatchObject({includeInTotal:true,customerVisible:false,pricingMode:'none'});
  expect(quoteTotal(next)).toBe(0);
  expect(summarizeQuoteInternalPricing(next.lines).knownInternalCost).toBe(80);
 });
});
