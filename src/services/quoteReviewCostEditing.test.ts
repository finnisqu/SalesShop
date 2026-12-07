import {describe,it,expect} from 'vitest';
import {quoteTotal,type Quote,type QuoteLine,type QuoteSection} from '../types/quote';
import {applyReviewCostEdits,reviewCostFields} from './quoteReviewCostEditing';

const section:QuoteSection={id:'a',title:'Kitchen',customerVisible:true,scope:{
 takeoffPieces:[{id:'p',name:'Top',lengthIn:72,widthIn:24,count:1}],
 takeoffSinks:[{id:'sink',name:'Single bowl',category:'kitchen',count:2,includeInPricing:true},
  {id:'spec',name:'Specification only',category:'kitchen',count:1,includeInPricing:false}],
 shopCostRateSf:14.5,
}};
const line=(id:string,patch:Partial<QuoteLine>={}):QuoteLine=>({id,sectionId:'a',kind:'item',
 description:'Test charge',pricingMode:'direct',amount:85,customerVisible:true,includeInTotal:true,...patch});
const fixture=()=>({status:'Draft',documentType:'quote',sections:[section],
 lines:[line('top',{kind:'material',internalCost:500}),
  line('sink',{kind:'sink',takeoffSinkId:'sink'}),line('edge',{kind:'rate'}),
  line('general',{sectionId:undefined}),line('off',{includeInTotal:false})]} as Quote);
describe('editable private costs in Pricing Review',()=>{
 it('updates only internal values and preserves the selling total, measured pieces and other scopes',()=>{
  const quote=fixture();
  const next=applyReviewCostEdits(quote,'a',[
   {key:'scope:installCostRateSf',value:5},{key:'scope:shopCostRateSf',value:undefined},
   {key:'scope:slabAreaOverrideSf',value:42.25},{key:'line:top',value:699.68},
   {key:'line:edge',value:20},{key:'sink:sink',value:95},
  ])!;
  expect(quoteTotal(next)).toBe(quoteTotal(quote));
  expect(next.sections[0].scope?.takeoffPieces).toBe(section.scope?.takeoffPieces);
  expect(next.sections[0].scope).toMatchObject({installCostRateSf:5,shopCostRateSf:undefined,slabAreaOverrideSf:42.25});
  expect(next.sections[0].scope?.takeoffSinks?.[0].internalCostOverride).toBe(95);
  expect(next.lines.map(l=>l.internalCost)).toEqual([699.68,undefined,20,undefined,undefined]);
  expect(next.lines[1]).toBe(quote.lines[1]);
 });
 it('General edits only General charges; refuses excluded lines, invalid estimates and mixed scope targets',()=>{
  const q=fixture();
  expect(reviewCostFields(q,null).map(x=>x.key)).toEqual(['line:general']);
  expect(applyReviewCostEdits(q,null,[{key:'line:general',value:0}])?.lines[3]?.internalCost).toBe(0);
  for(const edit of [
   {key:'line:general',value:1},{key:'line:off',value:1},{key:'sink:spec',value:1},
   {key:'scope:slabPurchaseQuantityOverride',value:0},{key:'scope:shopCostRateSf',value:NaN},
  ])expect(applyReviewCostEdits(q,'a',[edit])).toBeNull();
 });
});
