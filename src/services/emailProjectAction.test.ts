import {afterEach,describe,expect,it,vi} from 'vitest';
import {emptyProjectAction,makeProjectAction} from './projectActions';
import {gmailMilestoneSources,linkedEmailMilestone,prepareEmailMilestone,
 rememberEmailMilestone,suggestEmailMilestone} from './emailProjectAction';

afterEach(()=>vi.unstubAllGlobals());
const id='12345678-1234-1234-1234-123456789abc';
const scope='org:one:user:one',mailbox='owner@example.test';
const row=makeProjectAction({...emptyProjectAction,group:'building',groupName:'Building 5',
 title:'Install countertops',dueDate:'2027-04-16',notes:'Wait for cabinet sign-off.'},id);

describe('Gmail to Project Actions',()=>{
 it('suggests one complete valid date and ignores quoted history',()=>{
  expect(suggestEmailMilestone('Re: Building 5 install','Please plan installation April 21, 2027.\n> April 16, 2027\n----- Original Message -----\n2027-03-16'))
   .toEqual({title:'Building 5 install',dueDate:'2027-04-21'});
  expect(suggestEmailMilestone('Install','Possible movement from 4/21/2027 to 2027-04-22.').dueDate).toBe('');
  expect(suggestEmailMilestone('Install','Friday or February 30, 2027.').dueDate).toBe('');
  expect(suggestEmailMilestone('Install','4/5/2027 is the current plan.').dueDate).toBe('');
  expect(suggestEmailMilestone('Install','Apr. 21st, 2027 (2027-04-21)').dueDate).toBe('2027-04-21');
 });
 it('updates only the open selected deadline and rejects already linked duplicates',()=>{
  expect(prepareEmailMilestone([row],{title:'Do not replace title',actionId:id,dueDate:'2027-04-21',linkedId:id}).rows)
   .toEqual([{...row,dueDate:'2027-04-21'}]);
  expect(()=>prepareEmailMilestone([row],{title:'Duplicate',actionId:'',dueDate:'2027-04-21',linkedId:id})).toThrow('already linked');
  expect(()=>prepareEmailMilestone([{...row,completed:true}],{title:'',actionId:id,dueDate:'2027-04-21'})).toThrow('open milestone');
  expect(()=>prepareEmailMilestone([row],{title:'',actionId:id,dueDate:'2027-04-16'})).toThrow('different');
 });
 it('stores just the reference in this browser and isolates it by mailbox, team, and deal',()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('localStorage',{getItem:(key:string)=>memory.get(key)??null,
    setItem:(key:string,value:string)=>memory.set(key,value)});
  const reference={dealId:'deal-1',actionId:id,threadId:'thread-1',snippet:'must not persist'};
  rememberEmailMilestone(scope,mailbox,reference);
  expect(linkedEmailMilestone(scope,mailbox,'deal-1','thread-1')).toBe(id);
  expect([...memory.values()]).toEqual(['[{"dealId":"deal-1","actionId":"'+id+'","threadId":"thread-1"}]']);
  expect(gmailMilestoneSources(scope,mailbox,'deal-1').get(id))
   .toBe('https://mail.google.com/mail/?authuser=owner%40example.test#all/thread-1');
  expect(gmailMilestoneSources(scope,'someone@example.test','deal-1').size).toBe(0);
  expect(gmailMilestoneSources('org:two:user:one',mailbox,'deal-1').size).toBe(0);
  expect(gmailMilestoneSources(scope,mailbox,'deal-2').size).toBe(0);
  expect(()=>rememberEmailMilestone(scope,mailbox,{dealId:'deal-1',actionId:id,threadId:'../bad'})).toThrow();
 });
});
