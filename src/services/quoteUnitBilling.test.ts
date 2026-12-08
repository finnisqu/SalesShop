import {applyQuoteScopeRowBatch} from './quoteScopeRowBatch';
import {duplicateQuoteScopeRows} from './quoteScopeRowDuplicate';
import {createQuoteTableOrder,moveQuoteLineToArea} from './quoteStructure';
import {describe,expect,it,vi} from 'vitest';
import type {Quote} from '../types/quote';
import {quoteTotal} from '../types/quote';
import {isUnitBillingLine,planUnitBilling,unitBillingNeedsRefresh,withUnitBilling} from './quoteUnitBilling';
import {withPriceRounding} from './quotePriceRounding';
import * as customerReceipt from './quoteCustomerReceipt';
import {copySalesDocument} from './quoteDocumentCopy';
import {auditQuoteDraft} from './quoteDraftAudit';
import {quoteCloudLineMetadata,quoteCloudLineReference} from './quoteCloudLineMetadata';

const at='2026-12-08T13:50:00Z';
const opts={roundUnitSf:false,roundUnitDollars:true};
function fixture():Quote{
 return {
  id:'work',quoteNumber:'Q-QC',documentType:'quote',status:'Draft',title:'Test',revision:0,
  quoteDate:'2026-12-08',originalQuoteDate:'2026-12-08',createdAt:at,updatedAt:at,
  customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'',history:[],
  sections:[{id:'main',title:'Kitchen',customerVisible:true,scope:{
   takeoffLayout:{id:'a',name:'Unit A',quantity:3},
   takeoffPieces:[{id:'top',name:'Top',quantityBasis:'per-unit',count:3,lengthIn:40,widthIn:12}],
  }}],
  lines:[{id:'stone',sectionId:'main',kind:'material',description:'Countertop',pricingMode:'quantity-rate',
   quantity:10,rate:10.001,customerVisible:true,includeInTotal:true,
   quantitySource:{kind:'area-scope',sectionId:'main',field:'countertopSf',syncMode:'live',appliedAt:at,capturedValue:10}},
  ],
 };
}
describe('explicit multifamily billing on a quote draft',()=>{
 it('adds one exact selling adjustment, round-trips metadata and removes without rewriting prices',()=>{
  const base=fixture();
  const applied=withUnitBilling(base,opts,'bill')!;
  expect(quoteTotal(base)).toBe(100.01);
  expect(quoteTotal(applied)).toBe(102);
  const line=applied.lines.find(isUnitBillingLine)!;
  expect(line).toMatchObject({id:'bill',amount:1.99,internalCost:0,customerVisible:true});
  expect(quoteCloudLineMetadata(quoteCloudLineReference(line)).rateReference).toEqual(line.rateReference);
  expect(unitBillingNeedsRefresh(applied)).toBe(false);
  const reapplied=withUnitBilling(applied,opts,'second')!;
  expect(reapplied.lines.filter(isUnitBillingLine)).toEqual([line]);
  expect(withUnitBilling(reapplied,undefined,'unused')).toEqual(base);
 });
 it('detects stale selling and refuses stacking or altering an issued quote',()=>{
  const applied=withUnitBilling(fixture(),opts,'bill')!;
  expect(unitBillingNeedsRefresh({...applied,title:'Edited title'})).toBe(false);
  expect(unitBillingNeedsRefresh({...applied,lines:applied.lines.map(line=>line.id==='stone'?{...line,rate:14}:line)})).toBe(true);
  expect(unitBillingNeedsRefresh({...applied,lines:[...applied.lines,applied.lines[1]]})).toBe(true);
  expect(withUnitBilling({...applied,status:'Sent'},undefined,'ignored')).toBeUndefined();
  const alreadyRounded=withPriceRounding(fixture(),undefined,25,'rounding');
  expect(planUnitBilling(alreadyRounded,opts)).toMatchObject({ok:false});
 });
 it('blocks stale issuance and does not carry a private billing decision into copied drafts or receipts',()=>{
  const q=withUnitBilling(fixture(),opts,'bill')!;
  const receipt=customerReceipt.customerReceiptLines(q.lines,q.sections);
  expect(receipt.find(l=>l.id==='bill')).toEqual(expect.objectContaining({amount:1.99,customerVisible:true}));
  expect(receipt.find(l=>l.id==='bill')).not.toHaveProperty('rateReference');
  expect(receipt.find(l=>l.id==='bill')).not.toHaveProperty('internalCost');
  expect(quoteTotal({...q,lines:receipt})).toBe(102);
  const copied=copySalesDocument(q,{...fixture(),id:'copy',quoteNumber:'DRAFT-copy'});
  expect(copied.lines.some(isUnitBillingLine)).toBe(false);
  expect(quoteTotal(copied)).toBe(100.01);
  const target={...q,lines:q.lines.map(line=>line.id==='stone'?{...line,rate:11.005}:line)};
  expect(auditQuoteDraft(target).blockers.some(issue=>issue.id==='quote:unit-billing-stale')).toBe(true);
  expect(auditQuoteDraft({...target,status:'Sent'}).blockers.some(issue=>issue.id==='quote:unit-billing-stale')).toBe(false);
 });
 it('blocks issuance if receipt projection omits the applied adjustment',()=>{
  const applied=withUnitBilling(fixture(),opts,'bill')!;
  expect(auditQuoteDraft(applied).blockers.map(issue=>issue.id)).not.toContain('quote:receipt-reconciliation');
  const projection=vi.spyOn(customerReceipt,'customerReceiptLines').mockReturnValue(
   customerReceipt.customerReceiptLines(applied.lines.filter(line=>line.id!=='bill'),applied.sections));
  try{
   expect(auditQuoteDraft(applied).blockers).toContainEqual(expect.objectContaining({
    id:'quote:receipt-reconciliation',destination:{view:'preview'},
   }));
   expect(auditQuoteDraft({...applied,status:'Sent'}).blockers.map(issue=>issue.id)).not.toContain('quote:receipt-reconciliation');
  }finally{projection.mockRestore();}
 });
 it('keeps the quote-wide adjustment out of generic move, duplicate, and bulk operations',()=>{
  const applied=withUnitBilling(fixture(),opts,'bill')!;
  const selected=[{kind:'line' as const,id:'bill'}];
  for(const operation of ['move','delete','exclude','restore'] as const)
    expect(applyQuoteScopeRowBatch(applied,selected,operation,'main')).toBe(applied);
  expect(moveQuoteLineToArea(applied,'bill','main')).toBe(applied);
  expect(createQuoteTableOrder(applied).charges.__general).not.toContain('bill');
  expect(duplicateQuoteScopeRows(applied,selected,()=> 'duplicate')).toBeUndefined();
  expect(quoteTotal(applied)).toBe(102);
 });
 it('rejects missing or duplicated floor occurrences without altering the draft',()=>{
  const q=fixture();
  const layout=q.sections[0].scope!.takeoffLayout!;
  layout.occurrences=[{building:'North',floor:'1',units:2}];
  const missing=structuredClone(q);
  expect(planUnitBilling(q,opts)).toMatchObject({ok:false});
  expect(withUnitBilling(q,opts,'bill')).toBeUndefined();
  expect(q).toEqual(missing);
  layout.occurrences=[{building:'North',floor:'1',units:2},{building:'NORTH ',floor:'1',units:1}];
  expect(planUnitBilling(q,opts)).toMatchObject({ok:false});
  expect(quoteTotal(q)).toBe(100.01);
 });
});
