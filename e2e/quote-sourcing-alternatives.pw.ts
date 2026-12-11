import {expect,test,type Page} from '@playwright/test';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

async function openReview(page:Page){
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const build=beta.getByRole('button',{name:/Continue to Build Quote/}).filter({visible:true});
 if(await build.count())await build.first().click();
 const next=beta.getByRole('button',{name:/Continue to Pricing Review/}).filter({visible:true});
 if(await next.count())await next.first().click();
 else {
  const stage=beta.getByRole('navigation',{name:'Jump to quote stage'}).getByRole('button',{name:/^Pricing Review:/i});
  if(await stage.isVisible())await stage.click();
  else await beta.getByRole('button',{name:'Pricing Review',exact:true}).filter({visible:true}).first().click();
 }
 await beta.getByRole('button',{name:/Costs & margin/}).filter({visible:true}).first().click();
 const panel=beta.getByRole('region',{name:'Private quote-wide pricing review'});
 await expect(panel).toBeVisible();
 return beta;
}

test('sourced quotes keep supplier costs private and block issue until geometry is reviewed',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const ids=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'Supplier comparison QC'});
  const area=store.addSection(id);
  store.updateSection(id,area,{title:'Kitchen'});
  store.updateTakeoffPieces(id,area,[{id:'qc-countertop',name:'Top',lengthIn:72,widthIn:24,count:1}]);
  const q=useQuoteStore.getState().quotes.find(q=>q.id===id)!;
  const sell=q.lines.find(l=>l.sectionId===area)!;
  store.updateLine(id,sell.id,{rate:44});
  store.updateSection(id,area,{scope:{...q.sections.find(section=>section.id===area)?.scope,takeoffMaterial:'Synthetic Quartz'}});
  store.updateQuote(id,{companyName:'Synthetic Countertop Customer'});
  useNavigationStore.getState().openQuote(id);
  return {id,area};
 });
 const state=()=>page.evaluate(async({id})=>{
  const p='/src/store/quoteStore.ts',t='/src/types/quote.ts',s='/src/services/quoteSourcingState.ts';
  const {useQuoteStore}=await import(p),{quoteTotal}=await import(t),{sourcingState}=await import(s);
  const q=useQuoteStore.getState().quotes.find(q=>q.id===id)!;
  return {total:quoteTotal(q),selected:sourcingState(q)?.selected?.option.name};
 },ids);
 const review=await openReview(page);
 const details=review.locator('details').filter({has:page.getByText(/^Sourcing alternatives/)});
 const reopening=async()=>{
  await openReview(page);
  const summary=details.locator('summary');
  await expect(summary).toBeVisible();
  if(await details.getAttribute('open')===null)await summary.click();
 };
 const stages=review.getByRole('navigation',{name:'Jump to quote stage'});
 const contract=()=>stages.getByRole('button',{name:/^Contract Review:/i}).click();
 const paper=review.locator('.customer-quote-paper');
 const approval=review.getByRole('region',{name:'Contract Review and approval'});
 const approve=approval.getByRole('checkbox',{name:'I approve this quote'});
 const checkPrivacy=async()=>{
  await expect(paper).toBeVisible();
  await expect(paper).not.toContainText(/QC Supplier|QC-001|Synthetic cut-to-size|\$180\.00|\$20\.00|\$9\.00/);
 };
 await details.getByText('Sourcing alternatives',{exact:true}).click();
 await details.getByRole('button',{name:'Add sourcing option'}).click();
 const form=details.getByRole('form',{name:'Sourcing option'});
 await form.getByLabel('Option name').fill('Synthetic cut-to-size');
 await form.getByLabel('Sourcing method').selectOption('cut-to-size');
 await form.getByLabel('Supplier',{exact:true}).fill('QC Supplier');
 await form.getByLabel('Supplier quote reference').fill('QC-001');
 await form.getByLabel('Price date').fill('2026-12-01');
 await form.getByLabel('Material cost basis').selectOption('lot');
 await form.getByLabel('Fixed supplier lot cost').fill('180');
 await form.getByLabel('Freight for this offer').fill('20');
 await form.getByLabel('Tariff on material (%)').fill('5');
 await form.getByRole('button',{name:'Select available Areas'}).click();
 await form.getByRole('button',{name:'Save option'}).click();
 const row=details.getByRole('row',{name:/^Synthetic cut-to-size/});
 await expect(row).toContainText('Material $180.00');
 await expect(row).toContainText('Freight $20.00');
 await expect(row).toContainText('Tariff $9.00');
 const before=await state();
 expect(before.total).toBe(528);
 await row.getByRole('button',{name:'Apply',exact:true}).click();
 await expect(details.getByText(/Applied supplier option Synthetic cut-to-size/)).toBeVisible();
 expect(await state()).toEqual({total:before.total,selected:'Synthetic cut-to-size'});
 await contract();
 await expect(paper.locator('.customer-quote-total')).toContainText('$528.00');
 await checkPrivacy();
 await reopening();
 await page.evaluate(async({id,area})=>{
  const p='/src/store/quoteStore.ts';const {useQuoteStore}=await import(p);
  useQuoteStore.getState().updateTakeoffPieces(id,area,[{id:'qc-countertop',name:'Top',lengthIn:84,widthIn:24,count:1}]);
 },ids);
 await expect(details.getByText(/Takeoff geometry changed/)).toBeVisible();
 const resized=await state();
 expect(resized.total).toBe(616);
 await contract();
 await expect(paper.locator('.customer-quote-total')).toContainText('$616.00');
 await expect(approve).toBeDisabled();
 await expect(approval.getByRole('status')).toContainText('pricing issue');
 await expect(approval.getByRole('button',{name:'Approve quote to issue'})).toBeDisabled();
 await reopening();
 await details.getByRole('button',{name:'Use original estimate'}).click();
 await expect(details.getByText(/Takeoff geometry changed/)).toHaveCount(0);
 expect(await state()).toEqual({total:resized.total,selected:undefined});
 await row.getByRole('button',{name:'Apply',exact:true}).click();
 await expect(details.getByText(/Applied supplier option Synthetic cut-to-size/)).toBeVisible();
 await review.getByRole('navigation',{name:'Pricing Review steps'})
  .getByRole('button',{name:/Pricing questions/i}).click();
 const acknowledged=review.getByRole('checkbox',{name:/I reviewed the remaining items/});
 if(await acknowledged.isVisible())await acknowledged.check();
 await contract();
 await checkPrivacy();
 await expect(approve).toBeEnabled();
 await approve.check();
 await approval.getByRole('button',{name:'Issue approved quote',exact:true}).click();
 await expect(review.getByRole('region',{name:'Issued revision',exact:true})).toContainText('Quote issued');
 await expect(paper.locator('.customer-quote-total')).toContainText('$616.00');

 // Print in this same browser and parse the actual PDF, not just the live DOM.
 await page.evaluate(()=>{window.print=()=>{};});
 await review.getByRole('button',{name:'Print customer quote',exact:true}).click();
 const portal=page.locator('#sales-quote-print-root');
 await expect(portal.locator('.customer-quote-paper')).toContainText('$616.00');
 const bytes=await page.pdf({format:'Letter',preferCSSPageSize:true,printBackground:true});
 const task=getDocument({data:new Uint8Array(bytes),useSystemFonts:true});
 try{
  const pdf=await task.promise;
  const contents:string[]=[];
  for(let n=1;n<=pdf.numPages;n++){
   const content=await (await pdf.getPage(n)).getTextContent();
   contents.push(content.items.map(item=>'str' in item?item.str:'').join(' '));
  }
  const printed=contents.join(' ');
  expect(printed).toContain('$616.00');
  expect(printed).not.toMatch(/QC Supplier|QC-001|Synthetic cut-to-size|\$180\.00|\$20\.00|\$9\.00/);
 }finally{await task.destroy();}
 await page.reload();
 await contract();
 await expect(review.getByRole('region',{name:'Issued revision',exact:true})).toContainText('Quote issued');
 await expect(paper.locator('.customer-quote-total')).toContainText('$616.00');
});
