import {describe,expect,it,vi} from 'vitest';
import type {Activity,Company,Contact,Project} from '../types/crm';
import type {Quote} from '../types/quote';
import {activityAudience,matchesActivityFilters,createActivityFilterPredicate,DEFAULT_ACTIVITY_LOG_FILTERS,
 type ActivityLogFilters} from './activityLogFilters';
import {RELATIONSHIP_MARKERS,OUR_COMPANY_MARKER} from './companyRelationship';

const companies=[
 {id:'prospect',name:'Prospect LLC',kind:'customer',aliases:[RELATIONSHIP_MARKERS.prospect]},
 {id:'customer',name:'Customer Inc',kind:'customer',aliases:[RELATIONSHIP_MARKERS.customer]},
 {id:'legacy',name:'Legacy Co',kind:'customer'},
] as Company[];
const contacts=[
 {id:'p1',name:'Pat',companyId:'prospect'},
 {id:'p2',name:'Cam',companyId:'customer'},
] as Contact[];
const projects=[{id:'d1',name:'Bid',companyId:'prospect'}] as Project[];
const internal=(_person:Contact)=>false;
const call={id:'a1',type:'manual-touchpoint',summary:'Call with Pat',occurredAt:'2026-11-08T14:00:00Z',
 metadata:{interactionMethod:'call',relatedRecords:[{type:'contact',id:'p1'}]}} as Activity;
const email={id:'a2',type:'manual-touchpoint',summary:'Email with Cam',occurredAt:'2026-11-08T16:00:00Z',
 metadata:{interactionMethod:'email',relatedRecords:[{type:'contact',id:'p2'}]}} as Activity;
const system={id:'a3',type:'project-stage-changed',summary:'Stage changed',occurredAt:'2026-11-08T16:00:00Z',
 projectId:'d1'} as Activity;
const allQuotes=[] as Quote[];
const filtered=(activity:Activity,partial:Partial<ActivityLogFilters>)=>
 matchesActivityFilters(activity,{...DEFAULT_ACTIVITY_LOG_FILTERS,...partial},
  companies,contacts,projects,allQuotes,internal,new Date('2026-11-09T14:00:00Z'));
describe('Activity history filters',()=>{
 it('finds calls with prospective customers without returning customer email or automatic events',()=>{
  const options={method:'call' as const,audience:'prospect' as const,kind:'interactions' as const};
  expect(filtered(call,options)).toBe(true);
  expect(filtered(email,options)).toBe(false);
  expect(filtered(system,options)).toBe(false);
 });
 it('reads linked People and Deals, but does not call legacy customer-kind records Customers',()=>{
  expect(activityAudience(call,companies,contacts,projects,allQuotes,internal).has('prospect')).toBe(true);
  expect(filtered(email,{audience:'customer'})).toBe(true);
  const legacy={...system,companyId:'legacy',projectId:undefined};
  expect(filtered(legacy,{audience:'unclassified'})).toBe(true);
  expect(filtered(legacy,{audience:'customer'})).toBe(false);
 });
 it('treats an Our Company activity as internal, not as a partner or customer',()=>{
  const own={id:'self',name:'World Stone',kind:'non-customer',
   aliases:[OUR_COMPANY_MARKER]} as Company;
  const ownActivity={...call,metadata:{interactionMethod:'call' as const,
   relatedRecords:[{type:'company' as const,id:'self'}]}};
  const found=activityAudience(ownActivity,[...companies,own],contacts,projects,allQuotes,internal);
  expect(found.has('internal')).toBe(true);
  expect(found.has('partner')).toBe(false);
  expect(found.has('customer')).toBe(false);
 });
 it('builds lookup maps once for a batch and caches internal-contact classification only within it',()=>{
  const co=[...companies],pe=[...contacts],de=[...projects],qu=[...allQuotes];
  const scans=[vi.spyOn(co,'map'),vi.spyOn(pe,'map'),vi.spyOn(de,'map'),vi.spyOn(qu,'map')];
  const isInternal=vi.fn((person:Contact)=>person.id==='p1');
  const opts={...DEFAULT_ACTIVITY_LOG_FILTERS,audience:'internal' as const};
  const sample=Array.from({length:1000},(_,i)=>({...(i%2===0?call:email),id:'a'+i}));
  const predicate=createActivityFilterPredicate(opts,co,pe,de,qu,isInternal);
  expect(sample.filter(predicate)).toHaveLength(500);
  for(const scan of scans)expect(scan).toHaveBeenCalledTimes(1);
  expect(isInternal).toHaveBeenCalledTimes(2);
  // A changed snapshot must rebuild the indexes and internal classification.
  const refreshed=createActivityFilterPredicate(opts,co,pe,de,qu,()=>false);
  expect(sample.filter(refreshed)).toHaveLength(0);
  for(const scan of scans)expect(scan).toHaveBeenCalledTimes(2);
 });
 it('does not build audience indexes for the all-audiences filter',()=>{
  const co=[...companies],pe=[...contacts],de=[...projects],qu=[...allQuotes];
  const scans=[vi.spyOn(co,'map'),vi.spyOn(pe,'map'),vi.spyOn(de,'map'),vi.spyOn(qu,'map')];
  const isInternal=vi.fn(internal);
  const predicate=createActivityFilterPredicate({...DEFAULT_ACTIVITY_LOG_FILTERS,method:'email'},co,pe,de,qu,isInternal);
  expect([call,email,system].filter(predicate)).toEqual([email]);
  for(const scan of scans)expect(scan).not.toHaveBeenCalled();
  expect(isInternal).not.toHaveBeenCalled();
 });
 it('preserves quote visibility, multi-record and missing-link behavior',()=>{
  const quoted={...system,projectId:undefined,quoteId:'visible'} as Activity;
  const mixed={...call,metadata:{...call.metadata,relatedRecords:[
   {type:'contact' as const,id:'p1'},{type:'company' as const,id:'customer'},
  ]}};
  const visible=[{id:'visible',companyId:'customer'}] as Quote[];
  const hidden={...quoted,quoteId:'not-visible'};
  const pick=(audience:ActivityLogFilters['audience'])=>createActivityFilterPredicate(
   {...DEFAULT_ACTIVITY_LOG_FILTERS,audience},companies,contacts,projects,visible,internal);
  expect([quoted,mixed,hidden].filter(pick('customer'))).toEqual([quoted,mixed]);
  expect([quoted,mixed,hidden].filter(pick('prospect'))).toEqual([mixed]);
  expect([quoted,mixed,hidden].filter(pick('unlinked'))).toEqual([hidden]);
 });
 it('supports toggling system events and rolling windows',()=>{
  expect(filtered(system,{kind:'system',period:'7'})).toBe(true);
  expect(filtered(system,{kind:'interactions'})).toBe(false);
  expect(filtered(call,{period:'7'})).toBe(true);
  expect(filtered(call,{period:'7',method:'text'})).toBe(false);
  expect(filtered({...call,occurredAt:'2026-07-01T00:00:00Z'},{period:'30'})).toBe(false);
 });
});
