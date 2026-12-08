import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
const classicExport=JSON.parse(readFileSync(new URL('../src/services/fixtures/cad-lite-classic-v159-project.json',import.meta.url),'utf8'));
const project={
 project:{name:'CAD Lite project QC',notes:'Do not import notes'},ui:{workspace:'slab'},
 layouts:[{id:'layout',name:'Unit A',quantity:2,areas:[{id:'kitchen',name:'Kitchen'},{id:'bath',name:'Bath'}],
  pieces:[
   {id:'island',name:'Island',areaId:'kitchen',pieceGroupId:'island-g',pieceGroupName:'Island group',w:81.997,h:25.5,rotation:90,price:9999},
   {id:'splash',name:'Splash',areaId:'kitchen',w:81.997,h:4,pieceType:'backsplash'},
   {id:'vanity',name:'Vanity',areaId:'bath',w:48,h:22},
  ]},
  {id:'layout2',name:'Unit B',quantity:3,areas:[{id:'kitchen',name:'Kitchen'}],pieces:[
   {id:'main',name:'Main',areaId:'kitchen',pieceGroupId:'g',pieceGroupName:'Main run',w:60,h:24},
  ]}],
};
const file=(value:unknown)=>({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});
async function openQuote(page:Page,origin:string){
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const id=await page.evaluate(async()=>{
  const quotePath='/src/store/quoteStore.ts',navPath='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(quotePath),{useNavigationStore}=await import(navPath);
  const id=useQuoteStore.getState().createQuote({title:'CAD hierarchy QC'});
  useNavigationStore.getState().openQuote(id);return id;
 });
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const worksheet=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await worksheet.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 return {beta,id};
}
test('CAD Project JSON preserves layouts, areas and groups, with atomic undo and repeat count',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Representative phone and desktop');
 const {beta,id}=await openQuote(page,new URL(baseURL!).origin);
 const opener=beta.getByRole('group',{name:'Layout and CAD import tools'}).getByRole('button',{name:'Import CAD Lite'});
 await expect(opener).toBeVisible();
 await opener.click();
 const dialog=page.getByRole('dialog',{name:'Import CAD Lite takeoffs'});
 const input=dialog.getByLabel('CAD Lite JSON file');
 await input.setInputFiles(file({format:'not-cad'}));
 await expect(dialog.getByRole('alert')).toContainText('Unsupported CAD Lite file');
 await expect(dialog.getByRole('button',{name:'Import Areas',exact:true})).toBeDisabled();
 await input.setInputFiles(file(classicExport));
 await expect(dialog.getByText('Classic export QC',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('row',{name:/Piece 1 1 40 25.5/})).toBeVisible();
 await input.setInputFiles(file(project));
 await expect(dialog.getByText('CAD Lite project QC',{exact:true})).toBeVisible();
 await expect(dialog.getByRole('row',{name:/Island group Island 2 81.997 25.5/})).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Import 3 Areas',exact:true})).toBeEnabled();
 const bounds=await dialog.boundingBox(),viewport=page.viewportSize()!;
 expect(bounds!.x).toBeGreaterThanOrEqual(0);
 expect(bounds!.x+bounds!.width).toBeLessThanOrEqual(viewport.width+1);
 expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(viewport.height+1);
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(0);
 await opener.click();await input.setInputFiles(file(project));
 await dialog.getByRole('button',{name:'Import 3 Areas',exact:true}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(2);
 const unitA=beta.locator('.qqt-layout-block').filter({has:page.locator('.qqt-layout-heading').getByText('Unit A',{exact:true})});
 await expect(unitA.locator('.qqt-area-block')).toHaveCount(2);
 await expect(unitA.locator('.qqt-piece-group-heading')).toContainText('Island group');
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('×2 units');
 await opener.click();await input.setInputFiles(file(project));
 await expect(dialog.getByText(/3 matching Area name/)).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Import 3 Areas',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await beta.getByRole('button',{name:'Undo import',exact:true}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(0);
 await opener.click();await input.setInputFiles(file(project));
 await dialog.getByRole('button',{name:'Import 3 Areas',exact:true}).click();
 // Seed a priced fixture and a spec-only fixture to exercise the same
 // managed sink rows the normal + Sink editor writes.
 await page.evaluate(async id=>{
  const path='/src/store/quoteStore.ts';const {useQuoteStore}=await import(path);
  const store=useQuoteStore.getState(),q=store.quotes.find(q=>q.id===id)!;
  const kitchen=q.sections.find(s=>s.title==='Unit A · Kitchen')!;
  const bath=q.sections.find(s=>s.title==='Unit A · Bath')!;
  store.updateTakeoffSinks(id,kitchen.id,[{id:'qc-kitchen-sink',name:'QC Kitchen Sink',category:'kitchen',count:2,unitPrice:75,includeInPricing:true}]);
  store.updateTakeoffSinks(id,bath.id,[{id:'qc-vanity-sink',name:'QC Vanity Sink',category:'vanity',count:4,includeInPricing:false}]);
 },id);
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Kitchen Sink',exact:true})).toHaveText('2');
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Vanity Sink',exact:true})).toHaveText('4');
 await unitA.getByRole('button',{name:'Change units',exact:true}).click();
 const qtyDialog=page.getByRole('dialog',{name:'Change layout quantity'});
 await qtyDialog.getByRole('spinbutton',{name:'Layout quantity (units)'}).fill('4');
 await qtyDialog.getByLabel('I will review unlinked quantities and charges.').check();
 await qtyDialog.getByRole('button',{name:'Apply quantity'}).click();
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('×4 units');
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Kitchen Sink',exact:true})).toHaveText('4');
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Vanity Sink',exact:true})).toHaveText('8');
 if(info.project.name==='phone-390'){
  // On phones the compact Takeoffs row omits the inline selling cell;
  // the actual price is available in the sink's More options sheet.
  await unitA.getByRole('button',{name:/More options for .*sink qc-kitchen-sink/}).click();
  const sinkDetails=page.getByRole('dialog',{name:'Edit QC Kitchen Sink',exact:true});
  await expect(sinkDetails.getByLabel('Takeoff row information')).toContainText('$300.00');
  await sinkDetails.getByRole('button',{name:'Close line details',exact:true}).click();
 }else{
  await expect(unitA.getByRole('button',{name:'Edit Sink selling total QC Kitchen Sink',exact:true})).toHaveText('300');
 }
 await expect(beta.getByRole('button',{name:'Undo import',exact:true})).toHaveCount(0);
 await page.reload();
 const worksheet=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await worksheet.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('×4 units');
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Kitchen Sink',exact:true})).toHaveText('4');
 await expect(unitA.getByRole('button',{name:'Edit Sink quantity QC Vanity Sink',exact:true})).toHaveText('8');
 expect(await page.evaluate(async id=>{
  const path='/src/store/quoteStore.ts';const {useQuoteStore}=await import(path);
  const q=useQuoteStore.getState().quotes.find(q=>q.id===id)!;
  return q.lines.filter(l=>l.takeoffSinkId?.startsWith('qc-')).map(l=>[l.takeoffSinkId,l.quantity,l.rate,l.includeInTotal]);
 },id)).toEqual([['qc-kitchen-sink',4,75,true]]);
 expect(await page.evaluate(async id=>{
  const path='/src/store/quoteStore.ts';const {useQuoteStore}=await import(path);
  const q=useQuoteStore.getState().quotes.find(q=>q.id===id)!;
  return q.sections.filter(s=>s.scope?.takeoffLayout).map(s=>({
   name:s.title,qty:s.scope!.takeoffLayout!.quantity,count:s.scope!.takeoffPieces![0].count,
   group:s.scope!.takeoffPieces![0].takeoffGroup?.name??null,
  }));
 },id)).toEqual([
  {name:'Unit A · Kitchen',qty:4,count:4,group:'Island group'},
  {name:'Unit A · Bath',qty:4,count:4,group:null},
  {name:'Unit B · Kitchen',qty:3,count:3,group:'Main run'},
 ]);
});
test('manual Layout and Area, plus flat takeoff append remain optional',async({page,baseURL},info)=>{
 const duplicateKeys:string[]=[];
 page.on('console',message=>{
  if(message.type()==='error'&&message.text().includes('two children with the same key')){
   duplicateKeys.push(message.text());
  }
 });
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Representative phone and desktop');
 const {beta}=await openQuote(page,new URL(baseURL!).origin);
 await beta.getByRole('button',{name:'+ Layout',exact:true}).click();
 const d=page.getByRole('dialog',{name:'New layout'});
 await d.getByLabel('Layout name').fill('Unit C');
 await d.getByLabel('Layout quantity (units)').fill('5');
 await d.getByLabel('First Area name').fill('Kitchen');
 await d.getByRole('button',{name:'Create layout'}).click();
 const block=beta.locator('.qqt-layout-block');
 await expect(block.locator('.qqt-layout-heading')).toContainText('×5 units');
 await block.getByRole('button',{name:'+ Layout Area'}).click();
 const a=page.getByRole('dialog',{name:'Add Area to layout'});
 await a.getByLabel('Area name',{exact:true}).fill('Bathroom');
 await a.getByRole('button',{name:'Add Area'}).click();
 await expect(block.locator('.qqt-area-block')).toHaveCount(2);
 const first=block.locator('.qqt-area-block').first();
 await first.getByRole('button',{name:'+ Piece',exact:true}).click();
 await first.getByRole('button',{name:'Import CAD Lite',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Import CAD Lite takeoffs'});
 await dialog.getByText('Paste CAD export instead',{exact:true}).click();
 await dialog.getByLabel('CAD export JSON').fill(JSON.stringify({format:'cad-lite-takeoffs',version:1,layout:'Kitchen',pieces:[
  {name:'Flat island',lengthIn:40,widthIn:24,count:5},
 ]}));
 await dialog.getByRole('button',{name:'Review pasted export'}).click();
 await dialog.getByRole('button',{name:'Add 1 piece',exact:true}).click();
 await expect(first.getByText('Flat island',{exact:true})).toBeVisible();
 await expect(block.locator('.qqt-area-block')).toHaveCount(2);
 const row=first.locator('.qqt-row').filter({has:page.getByText('Flat island',{exact:true})});
 await row.getByRole('button',{name:info.project.name==='phone-390'?/More options for Unit C · Kitchen piece/:/More settings for Unit C · Kitchen piece/}).click();
 const detail=page.getByRole('dialog',{name:/Flat island/});
 await detail.getByLabel('Piece group').selectOption('__new');
 await detail.getByLabel('New group name').fill('Island group');
 await detail.getByRole('button',{name:'Create group'}).click();
 await detail.getByRole('button',{name:'Done',exact:true}).click();
 await expect(first.locator('.qqt-piece-group-heading').filter({hasText:'Island group'})).toBeVisible();
 expect(duplicateKeys).toEqual([]);
});

test('multifamily floor assignments resize linked work and rounding stays a private preview',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const {beta,id}=await openQuote(page,new URL(baseURL!).origin);
 await beta.getByRole('group',{name:'Layout and CAD import tools'}).getByRole('button',{name:'Import CAD Lite'}).click();
 const imported=page.getByRole('dialog',{name:'Import CAD Lite takeoffs'});
 await imported.getByLabel('CAD Lite JSON file').setInputFiles(file(project));
 await imported.getByRole('button',{name:'Import 3 Areas',exact:true}).click();
 const unitA=beta.locator('.qqt-layout-block').filter({has:page.locator('.qqt-layout-heading').getByText(/Unit A/)});
 const assignments=page.getByRole('dialog',{name:'Building and floor assignments'});
 const open=()=>unitA.getByRole('button',{name:'Building and floor',exact:true}).click();
 await open();
 await assignments.getByLabel('Layout variant').fill('ADA');
 const makeRow=async(index:number,building:string,floor:string,units:string)=>{
  await assignments.getByRole('button',{name:'Add building and floor'}).click();
  const row=assignments.getByRole('group',{name:'Assignment '+index,exact:true});
  await row.getByLabel('Building',{exact:true}).fill(building);
  await row.getByLabel('Floor',{exact:true}).fill(floor);
  await row.getByLabel('Units',{exact:true}).fill(units);
 };
 await makeRow(1,'B-1','01','3');
 await makeRow(2,'B-2','02','1');
 await expect(assignments.getByRole('status')).toContainText('4 assigned units');
 await assignments.getByRole('button',{name:'Save assignments'}).click();
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('×4 units');
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('ADA');
 const price=()=>page.evaluate(async id=>{
  const path='/src/store/quoteStore.ts',types='/src/types/quote.ts';
  const {useQuoteStore}=await import(path),{quoteTotal}=await import(types);
  const quote=useQuoteStore.getState().quotes.find(q=>q.id===id)!;
  return {total:quoteTotal(quote),lines:quote.lines};
 },id);
 const before=await price();
 await open();
 const second=assignments.getByRole('group',{name:'Assignment 2',exact:true});
 await second.getByLabel('Floor',{exact:true}).fill('03');
 await assignments.getByRole('button',{name:'Save assignments'}).click();
 expect(await price()).toEqual(before);
 await page.reload();
 const worksheet=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await worksheet.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await expect(unitA.locator('.qqt-layout-heading')).toContainText('×4 units');
 const next=beta.getByRole('button',{name:/Continue to Pricing Review/}).filter({visible:true});
 if(await next.count())await next.first().click();
 else await beta.getByRole('button',{name:'Pricing Review',exact:true}).filter({visible:true}).first().click();
 await beta.getByRole('button',{name:/Costs & margin/}).filter({visible:true}).first().click();
 await beta.getByText('Multifamily rollup',{exact:true}).click();
 await expect(beta.getByRole('row',{name:/B-1 · 01/})).toContainText('Unit A · ADA × 3');
 await expect(beta.getByRole('row',{name:/B-2 · 03/})).toContainText('Unit A · ADA × 1');
 await expect(beta.getByRole('row',{name:/Unassigned layout work/})).toBeVisible();
 await beta.getByRole('checkbox',{name:/Round each unit’s billed countertop SF up/}).check();
 await beta.getByRole('checkbox',{name:/Round each unit’s price up to a whole dollar/}).check();
 await expect(beta.getByText(/Unit-rounded quote preview/)).toContainText('Saved quote prices stay as entered.');
 expect(await price()).toEqual(before);
});
