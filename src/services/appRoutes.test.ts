import {describe,it,expect} from 'vitest';
import {parseSalesShopRoute,salesShopRoutePath} from './appRoutes';
import type {NavigationLocation} from '../store/navigationStore';
const loc=(patch:Partial<NavigationLocation>):NavigationLocation=>({view:'home',catalogSection:'materials',focusedProjectId:null,focusedCompanyId:null,focusedContactId:null,focusedQuoteId:null,...patch});
describe('SalesShop route navigation',()=>{
 it('maps private app destinations to reusable deep links',()=>{
   expect(parseSalesShopRoute('/home')).toEqual({view:'home'});
   expect(parseSalesShopRoute('/quotes')).toEqual({view:'quotes',focusedQuoteId:null});
   expect(parseSalesShopRoute('/connections')).toEqual({view:'dashboard'});
   expect(parseSalesShopRoute('/connections/companies/C%201')).toEqual({view:'dashboard',focusedCompanyId:'C 1'});
   expect(parseSalesShopRoute('/connections/people/person%2B1')).toEqual({view:'dashboard',focusedContactId:'person+1'});
   expect(parseSalesShopRoute('/connections/deals/project%2B1')).toEqual({view:'dashboard',focusedProjectId:'project+1'});
   expect(parseSalesShopRoute('/notebook')).toEqual({view:'notebook'});
   expect(parseSalesShopRoute('/tools')).toEqual({view:'tools'});
   expect(parseSalesShopRoute('/settings')).toEqual({view:'settings'});
   expect(parseSalesShopRoute('/catalog/suppliers')).toEqual({view:'catalog',catalogSection:'suppliers'});
   expect(parseSalesShopRoute('/catalog/tags')).toEqual({view:'catalog',catalogSection:'tags'});
   expect(parseSalesShopRoute('/board/projects/id%201')).toEqual({view:'dashboard',focusedProjectId:'id 1'});
   expect(parseSalesShopRoute('/board/accounts/abc')).toEqual({view:'dashboard',focusedCompanyId:'abc'});
   expect(parseSalesShopRoute('/quotes/quote%2Btwo')).toEqual({view:'quotes',focusedQuoteId:'quote+two'});
 });
 it('round-trips quote, project and catalog paths',()=>{
   for(const item of [loc({view:'home'}),loc({view:'quotes',focusedQuoteId:'Q/12'}),loc({view:'board',focusedProjectId:'my project'}),loc({view:'board',focusedCompanyId:'C-8'}),loc({view:'dashboard',focusedCompanyId:'new-account'}),loc({view:'dashboard',focusedContactId:'person 7'}),loc({view:'dashboard',focusedProjectId:'deal 2'}),loc({view:'catalog',catalogSection:'rates'}),loc({view:'tools'})]){
     const parsed=parseSalesShopRoute(salesShopRoutePath(item));
     // The standalone legacy Board now lives inside Records. Old URLs still open the same IDs.
     expect(parsed?.view).toBe(item.view==='board'?'dashboard':item.view);
     if(item.focusedQuoteId)expect(parsed?.focusedQuoteId).toBe(item.focusedQuoteId);
     if(item.focusedProjectId)expect(parsed?.focusedProjectId).toBe(item.focusedProjectId);
     if(item.focusedCompanyId)expect(parsed?.focusedCompanyId).toBe(item.focusedCompanyId);
     if(item.focusedContactId)expect(parsed?.focusedContactId).toBe(item.focusedContactId);
   }
 });
 it('preserves encoded record IDs without decoding them twice',()=>{
  const ids=['literal%2F','unicode ✓','some/name','with whitespace'];
  for(const id of ids){
   for(const item of [loc({view:'quotes',focusedQuoteId:id}),loc({view:'dashboard',focusedProjectId:id}),
    loc({view:'dashboard',focusedContactId:id}),loc({view:'dashboard',focusedCompanyId:id})]){
    expect(parseSalesShopRoute(salesShopRoutePath(item))).toMatchObject(
     item.focusedQuoteId?{focusedQuoteId:id}:item.focusedProjectId?{focusedProjectId:id}:
      item.focusedContactId?{focusedContactId:id}:{focusedCompanyId:id});
   }
  }
 });
 it('rejects malformed percent escapes, blank or control-only record identifiers on every route',()=>{
  for(const prefix of ['/quotes/','/connections/companies/','/connections/deals/','/connections/people/',
   '/board/projects/','/board/accounts/']){
   for(const bad of ['%','%ZZ','%20','%00','abc%0A','x/y'])
    expect(parseSalesShopRoute(prefix+bad),prefix+bad).toBeNull();
  }
 });
 it('never treats signing, developer or unknown URLs as private navigation',()=>{
   for(const bad of ['/q/expired-token','/developer/console','/bogus','/catalog/unknown','/quotes/id/another','/connections/companies/id/extra','/connections/people/id/extra','/connections/people/%','/connections/deals/id/extra','/connections/deals/%'])expect(parseSalesShopRoute(bad)).toBeNull();
 });
});
