import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {CrmDocument} from '../types/crm';
import {localCrmRepository} from './crmRepository';

const storage=vi.hoisted(()=>({raw:null as unknown}));
vi.mock('./cloudAwareStorage',()=>({
 readLocalDocument:()=>storage.raw,
 writeLocalDocument:(_key:string,document:unknown)=>{storage.raw=JSON.parse(JSON.stringify(document));},
}));
const timestamp='2026-12-07T12:00:00Z';
beforeEach(()=>{storage.raw=null;});
describe('Company contact details local reload',()=>{
 it('restores details, distinguishes explicit clearing and leaves old records optional',()=>{
  const base={kind:'customer' as const,createdAt:timestamp,updatedAt:timestamp};
  const document:CrmDocument={schemaVersion:3,projects:[],contacts:[],activities:[],companies:[
   {...base,id:'one',name:'Builder',email:' info@example.com ',phone:' 864-555-0100 '},
   {...base,id:'two',name:'Cleared',email:'',phone:''},
   {...base,id:'three',name:'Legacy'},
  ]};
  localCrmRepository.save(document);
  const loaded=localCrmRepository.load().companies;
  expect(loaded[0]).toMatchObject({email:'info@example.com',phone:'864-555-0100'});
  expect(loaded[1]).toMatchObject({email:'',phone:''});
  expect(loaded[2].email).toBeUndefined();
  expect(loaded[2].phone).toBeUndefined();
  expect(localCrmRepository.load().companies[1]).toMatchObject({email:'',phone:''});
 });
});
