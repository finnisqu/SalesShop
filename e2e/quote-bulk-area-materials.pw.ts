import {expect,test,type Page} from '@playwright/test';

const initial=['Kitchen Original','Bath Original','Den Original'];
async function readQuote(page:Page,id:string){
 return page.evaluate(async id=>{
  const storePath='/src/store/quoteStore.ts',typePath='/src/types/quote.ts';
  const {useQuoteStore}=await import(storePath),{quoteTotal}=await import(typePath);
  const quote=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
  if(!quote)return null;
  return {labels:quote.sections.map((a:any)=>a.scope?.takeoffMaterial??''),
   variants:quote.sections.map((a:any)=>a.scope?.takeoffMaterialReference?.variantId??null),
   rates:quote.lines.filter((l:any)=>l.quantitySource?.field==='countertopSf').map((l:any)=>l.rate),
   total:quoteTotal(quote),undo:useQuoteStore.getState().undoStacks[id]?.length??0};
 },id);
}

test('selected Areas can share Catalog material, copy or clear it with atomic Undo and unchanged prices',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.addInitScript(()=>localStorage.setItem('salesshop-company-settings-v1',JSON.stringify({
  organizationName:'Bulk material QC',stockMaterials:[{id:'bulk-stone',name:'QC Winter Stone',brand:'Demo',
   materialType:'Quartz',active:true,stockProgram:true,unit:'sf',variants:[{id:'bulk-variant',active:true,
    thickness:'3cm',finish:'Polished',purchaseOptions:[
     {id:'bulk-program',active:true,label:'Bulk Stock',pricingBasis:'sf',costPerSf:22}]}]}]})));
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const id=await page.evaluate(async()=>{
  const path='/src/store/quoteStore.ts',nav='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(path),{useNavigationStore}=await import(nav);
  const store=useQuoteStore.getState();
  const id=store.createQuote({title:'Bulk Material QC'});
  for(const [index,title] of ['Kitchen','Bath','Den'].entries()){
   const area=store.addSection(id);
   store.updateSection(id,area,{title});
   store.updateTakeoffPieces(id,area,[{id:'qc-top-'+index,name:title+' Top',count:1,lengthIn:72,widthIn:24}]);
   const line=useQuoteStore.getState().quotes.find((q:any)=>q.id===id).lines.find((l:any)=>l.sectionId===area);
   store.updateLine(id,line.id,{rate:49+index});
   store.selectTakeoffMaterial(id,area,title+' Original');
  }
  useNavigationStore.getState().openQuote(id);
  return id;
 });
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const ws=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await ws.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await ws.getByRole('button',{name:/^Areas overview/}).click();
 const overview=page.getByRole('dialog',{name:'Areas overview',exact:true});
 const select=async(...names:string[])=>{
  for(const name of names)await overview.getByRole('checkbox',{name:'Select '+name,exact:true}).check();
  await overview.getByRole('button',{name:'Change material for selected Areas',exact:true}).click();
 };
 const dialog=page.getByRole('dialog',{name:'Change material for selected Areas',exact:true});
 const launchPicker=()=>dialog.getByRole('combobox',{name:'Material: type to search Catalog'});
 const before=(await readQuote(page,id))!;
 expect(before.labels).toEqual(initial);
 expect(before.rates).toEqual([49,50,51]);
 await select('Kitchen','Bath');
 await launchPicker().fill('Winter');
 await expect(dialog.getByRole('button',{name:/QC Winter Stone/})).toBeVisible();
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await expect(dialog).toBeHidden();
 expect(await readQuote(page,id)).toEqual(before);
 await overview.getByRole('button',{name:'Change material for selected Areas',exact:true}).click();
 await launchPicker().fill('Winter');
 await dialog.getByRole('button',{name:/QC Winter Stone/}).click();
 await dialog.getByRole('button',{name:/3cm · Polished/}).click();
 expect(await readQuote(page,id)).toEqual(before);
 await dialog.getByRole('button',{name:'Apply material',exact:true}).click();
 const selected=(await readQuote(page,id))!;
 expect(selected.labels).toEqual(['Demo · QC Winter Stone · 3cm · Polished','Demo · QC Winter Stone · 3cm · Polished','Den Original']);
 expect(selected.variants).toEqual(['bulk-variant','bulk-variant',null]);
 expect(selected.rates).toEqual(before.rates);
 expect(selected.total).toBe(before.total);
 expect(selected.undo).toBe(before.undo+1);
 await overview.getByRole('button',{name:'Undo material changes',exact:true}).click();
 expect((await readQuote(page,id))?.labels).toEqual(initial);
 await select('Kitchen','Bath');
 await dialog.getByLabel('Material action').selectOption('copy');
 await dialog.getByLabel('Copy material from').selectOption({label:'Den · Den Original'});
 await dialog.getByRole('button',{name:'Apply material',exact:true}).click();
 expect((await readQuote(page,id))?.labels).toEqual(['Den Original','Den Original','Den Original']);
 await select('Bath','Den');
 await dialog.getByLabel('Material action').selectOption('clear');
 await dialog.getByRole('button',{name:'Clear selected materials',exact:true}).click();
 await page.reload();
 await expect.poll(async()=>await readQuote(page,id)).toMatchObject({labels:['Den Original','',''],rates:before.rates,total:before.total});
});
