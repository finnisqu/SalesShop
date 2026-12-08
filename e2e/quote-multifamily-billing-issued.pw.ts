import {expect,test} from '@playwright/test';
import type {Quote} from '../src/types/quote';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';

test('issued per-unit billing stays frozen in the quote, PDF and history',async({page,baseURL},info)=>{
 test.skip(!['phone-320','phone-390','desktop-1280','desktop-1440'].includes(info.project.name));
 const at='2026-12-08T13:46:00Z';
 const draft:Quote={
  id:'mf_billing_qc',quoteNumber:'Q-MF-QC',documentType:'quote',status:'Draft',
  title:'Synthetic multifamily quote',companyName:'Synthetic Customer',revision:0,
  quoteDate:'2026-12-08',originalQuoteDate:'2026-12-08',createdAt:at,updatedAt:at,
  customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'PRIVATE UNIT BILLING WORKSHEET',history:[],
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
   {id:'shipping',kind:'item',description:'One-time shipping',pricingMode:'direct',amount:8.03,customerVisible:true,includeInTotal:true},
   {id:'tax',kind:'tax',description:'Sales tax',pricingMode:'direct',amount:2,customerVisible:true,includeInTotal:true},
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
 const contract=()=>stages.getByRole('button',{name:/^Contract Review:/i}).click();
 const costs=async()=>{
  await stages.getByRole('button',{name:/^Pricing Review:/i}).click();
  await beta.getByRole('navigation',{name:'Pricing Review steps'}).getByRole('button',{name:/Costs & margin/}).click();
  await beta.getByText('Multifamily rollup',{exact:true}).click();
 };
 await costs();
 await beta.getByRole('checkbox',{name:/Round each unit’s price up to a whole dollar/}).check();
 await beta.getByRole('button',{name:'Apply per-unit billing',exact:true}).click();
 await expect(beta.getByText('Applied to this draft.',{exact:true})).toBeVisible();
 await beta.getByRole('navigation',{name:'Pricing Review steps'}).getByRole('button',{name:/Pricing questions/i}).click();
 const acknowledge=beta.getByRole('checkbox',{name:/I reviewed the remaining items/});
 if(await acknowledge.isVisible())await acknowledge.check();
 await contract();
 const paper=beta.locator('.customer-quote-paper');
 await expect(paper.locator('.customer-quote-total')).toContainText('$129.53');
 await expect(paper).toContainText('Per-unit billing adjustment');
 await expect(paper).not.toContainText('PRIVATE UNIT BILLING WORKSHEET');
 const approve=beta.getByRole('region',{name:'Contract Review and approval'});
 await approve.getByRole('checkbox',{name:'I approve this quote'}).check();
 await approve.getByRole('button',{name:'Issue approved quote',exact:true}).click();
 const issued=beta.getByRole('region',{name:'Issued revision',exact:true});
 await expect(issued).toContainText('Quote issued');
 await page.reload();
 await contract();
 await expect(issued).toContainText('Quote issued');
 await expect(paper.locator('.customer-quote-total')).toContainText('$129.53');
 await page.evaluate(()=>{window.print=()=>{};});
 await beta.getByRole('button',{name:'Print customer quote',exact:true}).click();
 const portal=page.locator('#sales-quote-print-root');
 await expect(portal).toContainText('$129.53');
 const bytes=await page.pdf({format:'Letter',preferCSSPageSize:true,printBackground:true});
 const pdfTask=getDocument({data:new Uint8Array(bytes),useSystemFonts:true});
 try{
  const pdf=await pdfTask.promise;
  const contents:string[]=[];
  for(let n=1;n<=pdf.numPages;n++){
   const content=await (await pdf.getPage(n)).getTextContent();
   contents.push(content.items.map(item=>'str' in item?item.str:'').join(' '));
  }
  const printed=contents.join(' ');
  expect(printed).toContain('$129.53');
  expect(printed).toMatch(/Per-unit billing adjustment/);
  expect(printed).toMatch(/Sales tax/);
  expect(printed).not.toMatch(/PRIVATE UNIT BILLING WORKSHEET|basisKey|roundUnitDollars|roundUnitSf/);
 }finally{await pdfTask.destroy();}
 // Reload closes the print portal without attempting an actual print.
 await page.reload();
 await contract();
 await issued.getByRole('button',{name:/Create editable revision/}).click();
 await costs();
 await beta.getByRole('button',{name:'Remove per-unit billing'}).click();
 await expect(beta.getByText('Removed from this draft.',{exact:true})).toBeVisible();
 await contract();
 await expect(paper.locator('.customer-quote-total')).toContainText('$127.54');
 await expect(paper).not.toContainText('Per-unit billing adjustment');
 await stages.getByRole('button',{name:/^Deal Details:/i}).click();
 await beta.locator('details[aria-label="Advanced deal and document settings"] > summary').click();
 await beta.getByRole('region',{name:'Quote document and history'}).getByRole('button',{name:'View issued revision 0'}).click();
 const frozen=page.getByRole('dialog',{name:'Historical customer quote'});
 await expect(frozen.locator('.customer-quote-total')).toContainText('$129.53');
 await expect(frozen).toContainText('Per-unit billing adjustment');
 await expect(frozen).not.toContainText('PRIVATE UNIT BILLING WORKSHEET');
});
