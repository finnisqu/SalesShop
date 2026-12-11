import {expect,test} from '@playwright/test';
test('compact quote exposes fabrication and charge details without changing existing work',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const {id,area,manual}=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'Unified Quote QC'});
  const area=store.addSection(id);store.updateSection(id,area,{title:'Kitchen'});
  store.updateTakeoffPieces(id,area,[{id:'top',name:'Island',lengthIn:72,widthIn:24,count:1,backsplash:true,splashHeightIn:4}]);
  store.updateTakeoffSinks(id,area,[{id:'sink',name:'QC sink',category:'kitchen',count:1,includeInPricing:true,unitPrice:100}]);
  const manual=store.addSection(id);store.updateSection(id,manual,{title:'Manual Bath',scope:{countertopSf:30}});
  useNavigationStore.getState().openQuote(id);return {id,area,manual};
 });
 const state=()=>page.evaluate(async id=>{const p='/src/store/quoteStore.ts',t='/src/types/quote.ts';const {useQuoteStore}=await import(p),{quoteTotal}=await import(t);const q=useQuoteStore.getState().quotes.find((x:any)=>x.id===id);return {sections:q.sections,lines:q.lines,total:quoteTotal(q)};},id);
 const before=await state();
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const nav=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await nav.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 if(info.project.name==='desktop-1280'){
  await beta.getByRole('button',{name:'Cost columns',exact:true}).click();
  await expect(beta.getByLabel('Additional columns for Kitchen').getByText('Known cost',{exact:true})).toBeVisible();
 }
 const sheet=beta.getByRole('region',{name:'Takeoff detail rows'});
 const kitchen=sheet.locator('[data-area-id="'+area+'"]');
 const bath=sheet.locator('[data-area-id="'+manual+'"]');
 await expect(kitchen).toHaveCount(1);
 await expect(bath).toHaveCount(1);
 if(info.project.name==='desktop-1280'){
  await nav.getByRole('button',{name:/Technical columns/}).click();
  await expect(sheet.getByText('Edge profile',{exact:true})).toBeVisible();
  await expect(kitchen).toHaveCount(1);
  expect(await state()).toEqual(before);
  const importIntoKitchen=kitchen.locator('.qqt-unified-area-actions').getByRole('button',{name:'Import CAD Lite',exact:true});
  await expect(importIntoKitchen).toHaveCount(1);
  await expect(importIntoKitchen).toBeVisible();
 }
 expect(await state()).toEqual(before);
 await kitchen.getByRole('button',{name:'Collapse Kitchen',exact:true}).click();
 await expect(kitchen.getByRole('button',{name:'Expand Kitchen',exact:true})).toBeVisible();
 await expect(kitchen.getByRole('button',{name:'+ Piece',exact:true})).toBeHidden();
 await expect(kitchen.getByRole('button',{name:'Material for Kitchen',exact:true})).toBeVisible();
 expect(await state()).toEqual(before);
 await kitchen.getByRole('button',{name:'Expand Kitchen',exact:true}).click();
 await kitchen.getByRole('button',{name:'Defaults',exact:true}).click();
 await kitchen.getByLabel('Default splash height (in)').fill('6');
 await kitchen.getByLabel('Default edge profile').fill('Ogee');
 await kitchen.getByRole('button',{name:'Set defaults',exact:true}).click();
 await kitchen.getByRole('button',{name:'Defaults',exact:true}).click();
 await kitchen.getByRole('button',{name:info.project.name==='desktop-1280'?'More settings for Kitchen sink':'More options for Kitchen sink sink',exact:true}).click();
 const detail=page.locator('.qqt-overlay').getByRole('dialog');
 await detail.getByRole('button',{name:'4″ spread'}).click();
 await detail.getByRole('button',{name:'Close line details'}).click();
 expect((await state()).sections.find((s:any)=>s.id===area).scope.takeoffSinks[0].faucetHoleOffsetsIn).toEqual([-2,0,2]);
 await kitchen.getByRole('button',{name:info.project.name==='desktop-1280'?'More settings for Kitchen piece':'More options for Kitchen piece top',exact:true}).click();
 await detail.getByRole('checkbox',{name:'Front',exact:true}).check();
 await detail.getByRole('button',{name:'Close line details'}).click();
 await kitchen.getByRole('button',{name:'More charge types for Kitchen'}).click();
 await page.getByRole('dialog',{name:'Add charge to Kitchen'}).getByRole('button',{name:'Mitered edge · IN'}).click();
 await expect(detail.getByText('Quantity follows measured Miter edge inches.',{exact:true})).toBeVisible();
 expect((await state()).lines.find((l:any)=>l.quantitySource?.field==='miterInches')).toMatchObject({quantity:72,unitLabel:'IN'});
 await detail.getByRole('button',{name:'Close line details'}).click();
 await kitchen.getByRole('button',{name:'More charge types for Kitchen'}).click();
 const chargeMenu=page.getByRole('dialog',{name:'Add charge to Kitchen'});
 const beforeDuplicate=await state();
 await chargeMenu.getByRole('button',{name:'Mitered edge · LF'}).click();
 await expect(chargeMenu.getByText('A linked charge already exists for this measurement. Edit that row.',{exact:true})).toBeVisible();
 expect(await state()).toEqual(beforeDuplicate);
 await chargeMenu.getByRole('button',{name:'Absorbed internal cost'}).click();
 await expect(detail).toBeVisible();
 await detail.getByLabel('Private charge cost',{exact:true}).fill('80');
 await detail.getByLabel('Private charge cost',{exact:true}).press('Tab');
 await detail.getByRole('button',{name:'Close line details'}).click();
 const after=await state();
 expect(after.total).toBe(before.total);
 expect(after.lines.find((l:any)=>l.internalOnlyCost)).toMatchObject({customerVisible:false,pricingMode:'none',internalCost:80,includeInTotal:true});
 page.once('dialog',d=>d.dismiss());
 await bath.getByRole('button',{name:'+ Piece',exact:true}).click();
 expect((await state()).sections.find((s:any)=>s.id===manual).scope.countertopSf).toBe(30);
 expect((await state()).sections.find((s:any)=>s.id===manual).scope.takeoffPieces??[]).toHaveLength(0);
 await kitchen.getByRole('button',{name:'+ Piece',exact:true}).click();
 expect((await state()).sections.find((s:any)=>s.id===area).scope.takeoffPieces.at(-1)).toMatchObject({splashHeightIn:6,edgeProfile:'Ogee'});
});

test('shared estimating views remember choices and preview or save missing costs without changing selling',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const id=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'View presets QC'});
  const area=store.addSection(id);
  store.updateSection(id,area,{title:'Kitchen'});
  store.updateTakeoffPieces(id,area,[{id:'top',name:'Top',lengthIn:72,widthIn:24,count:1}]);
  const quote=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
  const line=quote.lines.find((l:any)=>l.sectionId===area);
  store.updateLine(id,line.id,{rate:44,internalCost:100});
  store.updateSection(id,area,{scope:{...quote.sections.find((s:any)=>s.id===area).scope,
   takeoffMaterial:'QC Quartz',slabAreaOverrideSf:20,takeoffMaterialReference:{
    materialId:'test',stockProgram:false,pricingSource:'manual-line-rate',
    snapshot:{capturedAt:'2026-12-07',materialId:'test',materialName:'QC Quartz',materialType:'Quartz',
     stockProgram:false,supplier:'QC Distributor',sourceEffectiveDate:'2024-06-01',costPerSf:8,areaSf:20}
   }}});
  useNavigationStore.getState().openQuote(id);
  return id;
 });
 const state=()=>page.evaluate(async id=>{
  const p='/src/store/quoteStore.ts',t='/src/types/quote.ts';
  const {useQuoteStore}=await import(p),{quoteTotal}=await import(t);
  const s=useQuoteStore.getState(),q=s.quotes.find((q:any)=>q.id===id);
  return {total:quoteTotal(q),lines:q.lines,sections:q.sections};
 },id);
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const nav=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await nav.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 const before=await state();
 const preset=beta.getByLabel('Quote view preset');
 await preset.selectOption('Estimating');
 await expect(beta.getByRole('button',{name:'Cost columns',exact:true})).toHaveAttribute('aria-pressed','true');
 const areaView=beta.getByLabel('Additional columns for Kitchen');
 await expect(areaView.getByText('QC Distributor',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(areaView.getByText('2024-06-01',{exact:true}).filter({visible:true})).toBeVisible();
 await expect(preset).toHaveValue('Estimating');
 await expect(beta.getByRole('button',{name:'Selling columns',exact:true})).toHaveAttribute('aria-pressed','true');
 expect(await state()).toEqual(before);
 await preset.selectOption('Review');
 const summary=beta.locator('details.qq-estimate-summary');
 await summary.locator(':scope > summary').click();
 await expect(summary.getByText('Older supplier price',{exact:false})).toBeVisible();
 await summary.getByRole('button',{name:'Preview baseline'}).click();
 await expect(summary.getByTestId('quote-project-margin')).toHaveText('36.7%');
 await expect(summary.getByTestId('quote-target-sales')).toHaveText('$477.15');
 await summary.getByRole('spinbutton',{name:'Project target margin percent'}).fill('40');
 await expect(summary.getByTestId('quote-target-sales')).toHaveText('$556.67');
 await summary.locator('.qq-profit-areas > summary').click();
 const areaProfit=summary.getByRole('table',{name:'Area profitability'});
 await expect(areaProfit.getByRole('row',{name:/^Kitchen/})).toContainText('36.7%');
 await summary.getByRole('spinbutton',{name:'Project target margin percent'}).fill('');
 await expect(summary.getByTestId('quote-target-sales')).toHaveText('—');
 expect(await state()).toEqual(before);
 await summary.getByRole('button',{name:'Save missing costs'}).click();
 const saved=await state();
 expect(saved.total).toBe(before.total);
 expect(saved.lines).toEqual(before.lines);
 expect(saved.sections[0].scope).toMatchObject({shopCostRateSf:14.5,installCostRateSf:5});
 await summary.getByRole('button',{name:'Undo production costs'}).click();
 expect(await state()).toEqual(before);
 await nav.getByRole('button',{name:/^Areas overview/}).click();
 const overview=page.getByRole('dialog',{name:'Areas overview',exact:true});
 await expect(overview.getByRole('region',{name:'Quick Quote compact Area summary'})).toBeVisible();
 await overview.getByRole('button',{name:'Close Areas overview'}).click();
 await expect(overview).toBeHidden();
 await expect(preset).toHaveValue('Review');
 await preset.selectOption('Quick');
 await expect(beta.getByRole('button',{name:'Cost columns',exact:true})).toHaveAttribute('aria-pressed','false');
 expect(await state()).toEqual(before);
 await preset.selectOption('Fabrication');
 await page.reload();
 const continueBuild=page.getByRole('button',{name:/Continue to Build Quote/});
 await expect(preset.or(continueBuild).first()).toBeVisible();
 if(!await preset.isVisible())await continueBuild.click();
 await expect(preset).toHaveValue('Fabrication');
});

test('customer viewing controls open without pushing the document down and preserve quote pricing',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const id=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'Document pane QC'});
  for(let i=0;i<10;i++){
   const area=store.addSection(id);
   store.updateSection(id,area,{title:'Room '+(i+1)});
   store.updateTakeoffPieces(id,area,[{id:'top-'+i,name:'Countertop',lengthIn:72,widthIn:24,count:1}]);
   const q=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
   const l=q.lines.find((l:any)=>l.sectionId===area);
   if(l)store.updateLine(id,l.id,{rate:44,internalCost:100});
  }
  useNavigationStore.getState().openQuote(id);return id;
 });
 const state=()=>page.evaluate(async id=>{
  const p='/src/store/quoteStore.ts',t='/src/types/quote.ts';
  const {useQuoteStore}=await import(p),{quoteTotal}=await import(t);
  const q=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
  return {total:quoteTotal(q),lines:q.lines,sections:q.sections};
 },id);
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const nav=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await nav.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await beta.getByRole('button',{name:/^Contract review/i}).filter({visible:true}).first().click();
 const pane=beta.getByRole('region',{name:'Customer document preview'});
 const toggle=beta.getByRole('button',{name:'Customer viewing options',exact:true});
 const panel=beta.getByRole('region',{name:'Customer viewing options',exact:true});
 await expect(pane).toBeVisible();
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 await expect(panel).toBeHidden();
 await toggle.scrollIntoViewIfNeeded();
 const before=await state();
 const closed=await pane.boundingBox();
 await toggle.click();
 await expect(panel).toBeVisible();
 await expect(toggle).toHaveAttribute('aria-expanded','true');
 const opened=await pane.boundingBox(),options=await panel.boundingBox();
 expect(Math.abs(opened!.y-closed!.y)).toBeLessThan(5);
 const body=panel.locator('.qmb-preview-options-body');
 if(info.project.name==='desktop-1280'){
  expect(options!.x).toBeGreaterThanOrEqual(opened!.x+opened!.width-1);
  expect(Math.abs(options!.y-opened!.y)).toBeLessThan(3);
  await pane.evaluate(el=>{el.scrollTop=200;});
  const paperScroll=await pane.evaluate(el=>el.scrollTop);
  expect(paperScroll).toBeGreaterThan(0);
  await body.evaluate(el=>{el.scrollTop=150;});
  expect(await body.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
  expect(await pane.evaluate(el=>el.scrollTop)).toBe(paperScroll);
 }
 const qty=panel.getByRole('checkbox',{name:'Quantity',exact:true});
 const wasChecked=await qty.isChecked();
 await qty.setChecked(!wasChecked);
 expect(await state()).toEqual(before);
 await page.keyboard.press('Escape');
 await expect(panel).toBeHidden();
 await expect(toggle).toBeFocused();
 await toggle.click();
 await expect(qty).toHaveJSProperty('checked',!wasChecked);
 await panel.getByRole('button',{name:'Close customer viewing options'}).click();
 await expect(panel).toBeHidden();
 expect(await state()).toEqual(before);
});

test('selling rounding adjusts areas then project without altering base rates, and column toggles color matching cells',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const {id,area}=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const s=useQuoteStore.getState(),id=s.createQuote({title:'Price rounding QC'});
  const area=s.addSection(id);s.updateSection(id,area,{title:'Kitchen'});
  s.addCatalogLine(id,'material',{sectionId:area,description:'Quartz',pricingMode:'quantity-rate',quantity:12,rate:43.01,internalCost:250});
  s.addCatalogLine(id,'item',{description:'Delivery',pricingMode:'direct',amount:19.49,internalCost:5});
  useNavigationStore.getState().openQuote(id);return {id,area};
 });
 const read=()=>page.evaluate(async id=>{
  const p='/src/store/quoteStore.ts',t='/src/types/quote.ts';
  const {useQuoteStore}=await import(p),{quoteTotal}=await import(t);
  const q=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
  return {total:quoteTotal(q),lines:q.lines,sections:q.sections};
 },id);
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const nav=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await nav.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 const before=await read();
 const areaRow=beta.locator('[data-area-id="'+area+'"]');
 const areaSelect=areaRow.getByRole('combobox',{name:'Round up Kitchen price'});
 await expect(areaSelect).toBeVisible();
 await areaSelect.selectOption('10');
 await expect(areaRow.locator('.qqt-area-price')).toHaveText('$520.00');
 expect((await read()).total).toBe(539.49);
 const projectSelect=beta.getByRole('combobox',{name:'Round up project price'});
 await expect(projectSelect).toBeVisible();
 await projectSelect.selectOption('25');
 expect((await read()).total).toBe(550);
 expect((await read()).lines.filter((l:any)=>!l.rateReference?.priceRoundingIncrement)).toEqual(before.lines);
 expect((await read()).sections).toEqual(before.sections);
 await beta.getByRole('button',{name:'Cost columns',exact:true}).click();
 const toggle=beta.getByRole('button',{name:'Cost columns',exact:true});
 await expect(toggle).toHaveAttribute('data-quote-column','cost');
 await expect(areaRow).toHaveCount(1);
 const fact=areaRow.locator('[data-quote-column="cost"]').filter({hasText:'Known cost'});
 await expect(fact).toBeVisible();
 const colors=await fact.evaluate(el=>getComputedStyle(el).getPropertyValue('--qq-column-accent').trim());
 expect(colors).not.toBe('');
 if(info.project.name==='desktop-1280'){
  await nav.getByRole('button',{name:/Technical columns/}).click();
  await expect(areaRow).toHaveCount(1);
  await expect(beta.locator('.qqt-header [data-quote-column="technical"]').first()).toBeVisible();
 }
 await projectSelect.selectOption('');
 expect((await read()).total).toBe(539.49);
 await areaSelect.selectOption('');
 expect(await read()).toEqual(before);
});
