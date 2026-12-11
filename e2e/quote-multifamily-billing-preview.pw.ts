import {expect,test} from '@playwright/test';
import type {Quote} from '../src/types/quote';

test('per-unit billing changes the draft only on Apply and blocks stale issuance',async({page,baseURL},info)=>{
 test.skip(!['phone-320','phone-390','desktop-1280','desktop-1440'].includes(info.project.name));
 const at='2026-12-08T13:46:00Z';
 const draft:Quote={
  id:'mf_billing_qc',quoteNumber:'Q-MF-QC',documentType:'quote',status:'Draft',
  title:'Synthetic multifamily quote',companyName:'Synthetic Customer',revision:0,
  quoteDate:'2026-12-08',originalQuoteDate:'2026-12-08',createdAt:at,updatedAt:at,
  customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'',history:[],
  sections:[{id:'kitchen',title:'Kitchen',customerVisible:true,scope:{
   takeoffMaterial:'Synthetic Quartz',
   takeoffLayout:{id:'layout',name:'Unit A',quantity:3,occurrences:[
    {building:'North',floor:'1',units:1},{building:'North',floor:'2',units:2},
   ]},
   takeoffPieces:[{id:'top',name:'Top',quantityBasis:'per-unit',count:3,lengthIn:40,widthIn:12}],
  }}],
  lines:[
   {id:'tops',sectionId:'kitchen',kind:'material',description:'Countertops',pricingMode:'quantity-rate',
    quantity:10,rate:10.001,customerVisible:true,includeInTotal:true,
    quantitySource:{kind:'area-scope',sectionId:'kitchen',syncMode:'live',field:'countertopSf',capturedValue:10,appliedAt:at}},
   {id:'permit',sectionId:'kitchen',kind:'item',description:'One-time permit',pricingMode:'direct',amount:17.5,customerVisible:true,includeInTotal:true},
   {id:'shipping',kind:'item',description:'One-time shipping',pricingMode:'direct',amount:10.03,customerVisible:true,includeInTotal:true},
  ],
 };
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.addInitScript(quote=>{
  if(localStorage.getItem('salesshop-react-quotes-v1'))return;
  localStorage.setItem('salesshop-react-quotes-v1',JSON.stringify({schemaVersion:2,quotes:[quote],activeQuoteId:quote.id}));
  localStorage.setItem('salesshop-active-view-v1','quotes');
  localStorage.setItem('salesshop:quotes-mobile-beta-v1','1');
 },draft);
 await page.goto('/quotes/'+draft.id);
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const stages=beta.getByRole('navigation',{name:'Jump to quote stage'});
 const pricing=stages.getByRole('button',{name:/^Pricing Review:/i});
 await pricing.click();
 await beta.getByRole('navigation',{name:'Pricing Review steps'}).getByRole('button',{name:/Costs & margin/}).click();
 await beta.getByText('Multifamily rollup',{exact:true}).click();
 const totals=beta.getByRole('status',{name:'Multifamily billing preview totals'});
 await expect(totals).toContainText('Saved quote total $127.54. Quote preview $127.54. Difference $0.00.');
 await expect(beta.getByRole('row',{name:/North · 1/})).toContainText('$33.34');
 await expect(beta.getByRole('row',{name:/North · 2/})).toContainText('$66.67');
 await beta.getByRole('checkbox',{name:/Round each unit’s price up to a whole dollar/}).check();
 await expect(totals).toContainText('Saved quote total $127.54. Unit-rounded quote preview $129.53. Difference $1.99.');
 await stages.getByRole('button',{name:/^Contract Review:/i}).click();
 await expect(beta.locator('.customer-quote-paper .customer-quote-total')).toContainText('$127.54');
 await page.reload();
 await beta.getByRole('navigation',{name:'Jump to quote stage'}).getByRole('button',{name:/^Contract Review:/i}).click();
 await expect(beta.locator('.customer-quote-paper .customer-quote-total')).toContainText('$127.54');

 const costs=async()=>{
  await stages.getByRole('button',{name:/^Pricing Review:/i}).click();
  await beta.getByRole('navigation',{name:'Pricing Review steps'}).getByRole('button',{name:/Costs & margin/}).click();
  await beta.getByText('Multifamily rollup',{exact:true}).click();
 };
 const quoteState=()=>page.evaluate(async id=>{
  const path='/src/types/quote.ts';
  const {quoteTotal}=await import(path);
  const document=JSON.parse(localStorage.getItem('salesshop-react-quotes-v1')||'{}');
  const quote=document.quotes.find((q:Quote)=>q.id===id) as Quote;
  return {total:quoteTotal(quote),adjustments:quote.lines.filter(l=>l.rateReference?.estimate?.unitBilling).map(l=>l.amount)};
 },draft.id);
 await costs();
 await beta.getByRole('checkbox',{name:/Round each unit’s price up to a whole dollar/}).check();
 await beta.getByRole('button',{name:'Apply per-unit billing',exact:true}).click();
 await expect(beta.getByText('Applied to this draft.',{exact:true})).toBeVisible();
 await expect.poll(quoteState).toEqual({total:129.53,adjustments:[1.99]});
 await expect(beta.getByText(/saved quote includes a quote-wide billing adjustment of/)).toContainText('$1.99');
 await expect(beta.getByRole('row',{name:/North · 1/})).toContainText('$33.34');
 await stages.getByRole('button',{name:/^Contract Review:/i}).click();
 await expect(beta.locator('.customer-quote-paper .customer-quote-total')).toContainText('$129.53');
 await expect(beta.locator('.customer-quote-paper')).toContainText('Per-unit billing adjustment');
 await page.reload();
 await costs();
 await expect(beta.getByRole('checkbox',{name:/Round each unit’s price up to a whole dollar/})).toBeChecked();
 expect((await quoteState()).adjustments).toEqual([1.99]);

 await stages.getByRole('button',{name:/^Build Quote:/i}).click();
 await beta.getByRole('button',{name:'Edit Length Top',exact:true}).click();
 const length=beta.getByRole('textbox',{name:'Length Top',exact:true});
 await length.fill('44');
 await length.press('Enter');
 await costs();
 await expect(beta.getByText(/Applied per-unit billing needs review/)).toBeVisible();
 await beta.getByRole('button',{name:'Review estimating options',exact:true}).click();
 await expect(beta.getByRole('region',{name:'Estimating tools',exact:true})).toBeFocused();
 await stages.getByRole('button',{name:/^Contract Review:/i}).click();
 await expect(beta.getByRole('checkbox',{name:'I approve this quote'})).toBeDisabled();
 await costs();
 await beta.getByRole('button',{name:'Reapply per-unit billing'}).click();
 await expect.poll(async()=>(await quoteState()).total).toBe(138.53);
 await beta.getByRole('button',{name:'Remove per-unit billing'}).click();
 await expect(beta.getByText('Removed from this draft.',{exact:true})).toBeVisible();
 await expect.poll(quoteState).toEqual({total:137.54,adjustments:[]});
 await beta.getByRole('button',{name:'Undo billing change',exact:true}).click();
 await expect.poll(quoteState).toEqual({total:138.53,adjustments:[.99]});
});
