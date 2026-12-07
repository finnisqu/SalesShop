import {describe,expect,it} from 'vitest';
import type {QuoteLineMaterialReference} from '../types/quote';
import {materialBuyingEvidence} from './materialBuyingEvidence';

const today=new Date('2026-12-07T12:00:00Z');
const reference=(cost:number,date?:string)=>({
 sourceCostPerSf:cost,snapshot:{costPerSf:cost,sourceEffectiveDate:date,
 capturedAt:'2026-12-06T00:00:00Z'},
}) as QuoteLineMaterialReference;
describe('captured supplier buying evidence',()=>{
 it('warns about old pricing even when imported yesterday',()=>{
  expect(materialBuyingEvidence(reference(12.75,'2025-06-07'),today)).toEqual({
   costPerSf:12.75,effectiveDate:'2025-06-07',stale:true,
  });
 });
 it('does not represent import date as a supplier effective date',()=>{
  expect(materialBuyingEvidence(reference(0),today)).toEqual({costPerSf:0,effectiveDate:undefined,stale:false});
 });
 it('rejects malformed and impossible dates, and never invents a cost',()=>{
  expect(materialBuyingEvidence(reference(12,'2026-02-30'),today).effectiveDate).toBeUndefined();
  expect(materialBuyingEvidence(undefined,today).costPerSf).toBeUndefined();
 });
 it('uses a precise one-year review cutoff',()=>{
  expect(materialBuyingEvidence(reference(20,'2025-12-07'),today).stale).toBe(true);
  expect(materialBuyingEvidence(reference(20,'2025-12-08'),today).stale).toBe(false);
 });
});
