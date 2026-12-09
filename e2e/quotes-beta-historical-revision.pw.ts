import {test,expect} from '@playwright/test';
import type {Quote} from '../src/types/quote';

/** Synthetic draft and the current inline Contract Review; never cloud or email. */
test('issued customer revision remains frozen through revision and newer draft edits',async({page,baseURL},info)=>{
 test.skip(info.project.name!=='desktop-1440','Focused historical customer document desktop route');
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const draft:Quote={
  id:'quote_history_qc',quoteNumber:'Q-HISTORY-QC',documentType:'quote',
  originalQuoteDate:'2026-12-01',quoteDate:'2026-12-01',revision:0,status:'Draft',
  title:'Original Kitchen Version',companyName:'Synthetic Countertop Customer',
  sections:[{id:'kitchen',title:'Kitchen',customerVisible:true,customerDisplayMode:'detail'}],
  lines:[{id:'stone',sectionId:'kitchen',kind:'item',description:'Countertop',
   pricingMode:'direct',amount:400,internalCost:121.23,customerVisible:true,includeInTotal:true}],
  customerColumns:{quantity:false,rate:false,lineAmount:true},
  customerNotes:'',internalNotes:'PRIVATE HISTORICAL QC',history:[],
  createdAt:'2026-12-01T12:00:00Z',updatedAt:'2026-12-01T12:00:00Z',
 };
 await page.addInitScript(quote=>{
  if(localStorage.getItem('salesshop-react-quotes-v1'))return;
  localStorage.setItem('salesshop-react-quotes-v1',JSON.stringify({schemaVersion:2,quotes:[quote],activeQuoteId:quote.id}));
  localStorage.setItem('salesshop-active-view-v1','quotes');
  localStorage.setItem('salesshop:quotes-mobile-beta-v1','1');
 },draft);
 await page.goto('/quotes/'+draft.id);
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const stages=beta.getByRole('navigation',{name:'Jump to quote stage'});
 await stages.getByRole('button',{name:/^Contract Review:/i}).click();
 const preview=beta.locator('.customer-quote-paper');
 await expect(preview).toContainText('Original Kitchen Version');
 await expect(preview.locator('.customer-quote-total')).toContainText('$400.00');
 await expect(preview).not.toContainText('PRIVATE HISTORICAL QC');
 await expect(preview).not.toContainText('$121.23');
 const approval=beta.getByRole('region',{name:'Contract Review and approval'});
 await approval.getByRole('checkbox',{name:'I approve this quote'}).check();
 await approval.getByRole('button',{name:'Issue approved quote',exact:true}).click();
 const issued=beta.getByRole('region',{name:'Issued revision',exact:true});
 await expect(issued).toContainText('Quote issued');
 await issued.getByRole('button',{name:/Create editable revision/}).click();
 await beta.getByRole('textbox',{name:'Quote title'}).fill('New Island Draft');
 await page.evaluate(async id=>{
  const path='/src/store/quoteStore.ts';const {useQuoteStore}=await import(path);
  useQuoteStore.getState().updateLine(id,'stone',{amount:550});
 },draft.id);
 await stages.getByRole('button',{name:/^Contract Review:/i}).click();
 await expect(preview).toContainText('New Island Draft');
 await expect(preview.locator('.customer-quote-total')).toContainText('$550.00');
 await stages.getByRole('button',{name:/^Deal Details:/i}).click();
 await beta.locator('details[aria-label="Advanced deal and document settings"] > summary').click();
 const timeline=beta.getByRole('region',{name:'Quote document and history'});
 await timeline.getByRole('button',{name:'View issued revision 0'}).click();
 const past=page.getByRole('dialog',{name:'Historical customer quote'});
 await expect(past).toContainText('Original Kitchen Version');
 await expect(past).not.toContainText('New Island Draft');
 await expect(past.locator('.customer-quote-total')).toContainText('$400.00');
 await expect(past).not.toContainText('PRIVATE HISTORICAL QC');
 await past.getByRole('button',{name:'Close historical document'}).click();
 const stored=await page.evaluate(id=>{
  const doc=JSON.parse(localStorage.getItem('salesshop-react-quotes-v1')||'{}');
  const q=doc.quotes?.find((item:Quote)=>item.id===id);
  return {title:q?.title,revision:q?.revision,frozenTitle:q?.history?.[0]?.title,frozenTotal:q?.history?.[0]?.customerTotal};
 },draft.id);
 expect(stored).toEqual({title:'New Island Draft',revision:1,frozenTitle:'Original Kitchen Version',frozenTotal:400});
});
