import {test,expect} from '@playwright/test';
import {getDocument} from 'pdfjs-dist/legacy/build/pdf.mjs';
import type {Quote} from '../src/types/quote';

/** Exercise the real customer quote portal and Chromium's PDF renderer, with
 * browser headers/footers deliberately enabled. No customer records or cloud. */
for(const rowCount of [1,65]){
 test(`customer quote with ${rowCount} charge rows prints without browser margin text`,async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280'&&info.project.name!=='phone-390','Representative desktop and mobile print regression');
  const quote:Quote={
   id:'quote_print_margin_qc',quoteNumber:'Q-PRINT-QC-001',documentType:'quote',
   originalQuoteDate:'2026-01-15',quoteDate:'2026-01-15',revision:0,status:'Ready',
   title:'Clean Customer Document QC',companyName:'Synthetic Countertop Customer',
   sections:[{id:'scope',title:'Countertop scope',customerVisible:true,customerDisplayMode:'detail'}],
   lines:[
    ...Array.from({length:rowCount},(_,i)=>({
     id:'line_'+i,sectionId:'scope',kind:'item' as const,
     description:'CUSTOMER CHARGE '+String(i+1).padStart(3,'0'),
     pricingMode:'direct' as const,amount:125,customerVisible:true,includeInTotal:true,
    })),
    {id:'private-note',sectionId:'scope',kind:'note',description:'INTERNAL PRIVATE PRINT QC',
     pricingMode:'none',customerVisible:false,includeInTotal:false},
   ],
   customerColumns:{quantity:false,rate:false,lineAmount:true},
   customerNotes:'Synthetic customer notes',internalNotes:'PRIVATE INTERNAL NOTES QC',
   history:[],createdAt:'2026-01-15T12:00:00Z',updatedAt:'2026-01-15T12:00:00Z',
  };
  await page.addInitScript(document=>{
   localStorage.setItem('salesshop-react-quotes-v1',JSON.stringify(document));
   localStorage.setItem('salesshop-active-view-v1','quotes');
   localStorage.setItem('salesshop:quotes-mobile-beta-v1','1');
   // Do not open a native dialog; the PDF below is rendered with actual
   // browser-generated headers/footers requested, not an off-setting mock.
   (window as any).__printCalls=0;
   window.print=()=>{(window as any).__printCalls++};
  },{schemaVersion:2,quotes:[quote],activeQuoteId:quote.id});
  await page.goto('/quotes/'+quote.id);
  const beta=page.getByRole('main',{name:'Quotes mobile beta'});
  await expect(beta).toBeVisible();
  await beta.getByRole('navigation',{name:'Jump to quote stage'}).getByRole('button',{name:/^Contract Review:/i}).click();
  await expect(beta.locator('.customer-quote-paper')).toContainText('CUSTOMER CHARGE 001');
  if(rowCount===1){
   await beta.getByRole('button',{name:'Print preview',exact:true}).click();
   await page.locator('#sales-quote-print-root').getByRole('button',{name:'Print',exact:true}).click();
  }else{
   // Direct Print must use the same portal/styling as the manual preview path.
   await beta.getByRole('button',{name:'Print customer quote',exact:true}).click();
  }
  const portal=page.locator('#sales-quote-print-root');
  await expect(portal).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>(window as any).__printCalls)).toBe(1);
  await expect(portal.locator('.customer-quote-paper')).toContainText('Synthetic Countertop Customer');
  const url=page.url();
  const pdfPath=info.outputPath('customer-quote.pdf');
  const buffer=await page.pdf({path:pdfPath,format:'Letter',preferCSSPageSize:true,displayHeaderFooter:true,
   printBackground:true,margin:{top:'.55in',bottom:'.55in',left:'.55in',right:'.55in'}});
  await info.attach('customer-quote.pdf',{path:pdfPath,contentType:'application/pdf'});
  const task=getDocument({data:new Uint8Array(buffer),useSystemFonts:true});
  try{
   const pdf=await task.promise;
   if(rowCount===1)expect(pdf.numPages).toBe(1);
   else expect(pdf.numPages).toBeGreaterThan(1);
   const allTexts:string[]=[];
   for(let i=1;i<=pdf.numPages;i++){
    const printedPage=await pdf.getPage(i);
    const view=printedPage.getViewport({scale:1});
    expect(view.width).toBeCloseTo(612,0);
    expect(view.height).toBeCloseTo(792,0);
    const content=await printedPage.getTextContent();
    const items=content.items.filter(item=>'str' in item&&item.str.trim()!=='');
    const text=items.map(item=>'str' in item?item.str:'').join(' ');
    expect(text).not.toContain('SalesShop Quote');
    expect(text).not.toContain(url);
    expect(text).not.toContain(quote.id);
    expect(text).not.toContain('INTERNAL PRIVATE PRINT QC');
    expect(text).not.toContain('PRIVATE INTERNAL NOTES QC');
    expect(text).not.toContain('Print preview');
    // Every visible text baseline must stay within the original page's
    // .55in top/bottom gutters. This detects date/page-number decorations
    // even if the browser formats them differently by locale.
    for(const item of items){
     if(!('transform' in item))continue;
     expect(item.transform[5],`page ${i}: ${item.str}`).toBeGreaterThanOrEqual(35);
     expect(item.transform[5],`page ${i}: ${item.str}`).toBeLessThanOrEqual(757);
    }
    allTexts.push(text);
   }
   const text=allTexts.join(' ');
   expect(text).toContain('Q-PRINT-QC-001');
   expect(text).toContain('2026-01-15');
   expect(text).toContain('Synthetic Countertop Customer');
   expect(text).toContain('Synthetic customer notes');
   expect(text).toContain(rowCount===1?'$125.00':'$8,125.00');
   for(let n=1;n<=rowCount;n++){
    const label='CUSTOMER CHARGE '+String(n).padStart(3,'0');
    expect(text.split(label)).toHaveLength(2);
   }
  }finally{await task.destroy();}
  await portal.getByRole('button',{name:'Close print preview'}).click();
  await expect(portal).toHaveCount(0);
  expect(await page.title()).not.toContain('SalesShop Quote');
 });
}
