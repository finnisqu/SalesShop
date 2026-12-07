import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {quoteTotal,quoteLinesTotal,type Quote,type QuoteLine} from '../types/quote';
import {priceRoundUpAdjustment,reconcilePriceRounding,withPriceRounding,priceRoundingLine,isPriceRoundingLine} from './quotePriceRounding';
import {quoteCloudLineMetadata,quoteCloudLineReference} from './quoteCloudLineMetadata';
import {createQuoteRevisionSnapshot} from './quoteIntegrity';
import {useQuoteStore} from '../store/quoteStore';
import {auditQuoteDraft} from './quoteDraftAudit';
const original=useQuoteStore.getState();
beforeEach(()=>{
 const map=new Map<string,string>();
 vi.stubGlobal('localStorage',{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)});
});
afterEach(()=>{useQuoteStore.setState(original);vi.unstubAllGlobals();});
const charge=(id:string,amount:number,sectionId?:string):QuoteLine=>({id,sectionId,kind:'item',description:'Work',pricingMode:'direct',amount,internalCost:55,customerVisible:true,includeInTotal:true});
const fixture=():Quote=>({id:'rounding-q',documentType:'quote',status:'Draft',title:'Rounding QC',sections:[{id:'a',title:'Kitchen',customerVisible:true},{id:'b',title:'Bath',customerVisible:true}],lines:[charge('a1',102.13,'a'),charge('b1',32.89,'b'),charge('g',5.19)],history:[],customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'',quoteNumber:'DRAFT-q',quoteDate:'2026-12-07',originalQuoteDate:'2026-12-07',revision:1,createdAt:'2026-12-07',updatedAt:'2026-12-07'} as Quote);
describe('Selling price round-up',()=>{
 it('rounds using cents without charging already exact prices or credits',()=>{
  expect(priceRoundUpAdjustment(100.01,10)).toBe(9.99);
  expect(priceRoundUpAdjustment(100,10)).toBe(0);
  expect(priceRoundUpAdjustment(-4.21,10)).toBe(0);
  expect(priceRoundUpAdjustment(0,5)).toBe(0);
 });
 it('rounds individual areas before project; preserves original lines and cost',()=>{
  const initial=fixture();
  const area=withPriceRounding(initial,'a',10,'round-a');
  expect(quoteLinesTotal(area.lines.filter(l=>l.sectionId==='a'))).toBe(110);
  expect(quoteTotal(area)).toBe(148.08);
  const q=withPriceRounding(area,undefined,25,'round-g');
  expect(quoteTotal(q)).toBe(150);
  expect(priceRoundingLine(q)?.amount).toBe(1.92);
  expect(q.lines.filter(l=>!isPriceRoundingLine(l))).toEqual(initial.lines);
  expect(priceRoundingLine(q,'a')?.internalCost).toBe(0);
  expect(reconcilePriceRounding(q)).toBe(q);
  expect(quoteTotal(withPriceRounding(q,undefined,undefined,'unused'))).toBe(148.08);
 });
 it('reprices live after edits; no rounding for excluded work; exact zero is inactive',()=>{
  let q=withPriceRounding(fixture(),'a',10,'round-a');
  q=reconcilePriceRounding({...q,lines:q.lines.map(l=>l.id==='a1'?{...l,amount:120}:l)});
  expect(priceRoundingLine(q,'a')).toMatchObject({amount:0,customerVisible:false,includeInTotal:false});
  expect(auditQuoteDraft(q).findings?.some((x:any)=>x.title?.includes('Price rounding'))??false).toBe(false);
  q=reconcilePriceRounding({...q,lines:q.lines.map(l=>l.id==='a1'?{...l,includeInTotal:false}:l)});
  expect(priceRoundingLine(q,'a')?.amount).toBe(0);
 });
 it('rounding metadata is persisted in existing rate reference and freezes on issue',()=>{
  const q=withPriceRounding(fixture(),'a',25,'round-a');
  const line=priceRoundingLine(q,'a')!;
  expect(quoteCloudLineMetadata(quoteCloudLineReference(line)).rateReference?.priceRoundingIncrement).toBe(25);
  const issued={...q,status:'Sent' as const};
  expect(reconcilePriceRounding(issued)).toBe(issued);
  expect(withPriceRounding(issued,'a',50,'new')).toBe(issued);
  expect(createQuoteRevisionSnapshot(issued,'2026-12-07').customerTotal).toBe(quoteTotal(q));
 });
 it('store keeps rounding up to date during edits and undo/redo without changing base lines',()=>{
  const q=fixture();
  useQuoteStore.setState({quotes:[q],activeQuoteId:q.id,hydrated:true,undoStacks:{},redoStacks:{}});
  const get=()=>useQuoteStore.getState().quotes[0];
  const store=useQuoteStore.getState();
  store.setPriceRounding(q.id,'a',10);
  expect(quoteTotal(get())).toBe(148.08);
  store.setPriceRounding(q.id,undefined,25);
  expect(quoteTotal(get())).toBe(150);
  store.updateLine(q.id,'a1',{amount:127.01});
  expect(quoteTotal(get())).toBe(175);
  expect(get().lines.find(l=>l.id==='a1')?.internalCost).toBe(55);
  store.undoQuote(q.id);expect(quoteTotal(get())).toBe(150);
  store.redoQuote(q.id);expect(quoteTotal(get())).toBe(175);
  store.setPriceRounding(q.id,undefined,undefined);
  expect(quoteTotal(get())).toBe(168.08);
 });
});
