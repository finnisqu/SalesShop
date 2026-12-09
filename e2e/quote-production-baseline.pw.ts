import {expect,test,type Page} from '@playwright/test';
async function pricingReview(page:Page){
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const more=beta.getByRole('button',{name:/Continue to Build Quote/}).filter({visible:true});
 if(await more.count())await more.first().click();
 const pricing=beta.getByRole('button',{name:/Continue to Pricing Review/}).filter({visible:true});
 if(await pricing.count())await pricing.first().click();
 else await beta.getByRole('button',{name:'Pricing Review',exact:true}).filter({visible:true}).first().click();
 await beta.getByRole('button',{name:/Costs & margin/}).filter({visible:true}).first().click();
 const panel=beta.getByRole('region',{name:'Private quote-wide pricing review'});
 await expect(panel).toBeVisible();
 return panel;
}
test('Pricing Review previews, saves and undoes missing production rates without rewriting selling prices',async({page,baseURL},info)=>{
 test.skip(!['phone-320','phone-390','desktop-1280','desktop-1440'].includes(info.project.name));
 const origin=new URL(baseURL!).origin;
 await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const id=await page.evaluate(async()=>{
  const p='/src/store/quoteStore.ts',n='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(p),{useNavigationStore}=await import(n);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'Production Baseline QC'});
  for(const title of ['Kitchen','Bath']){
   const area=store.addSection(id);
   store.updateSection(id,area,{title});
   store.updateTakeoffPieces(id,area,[{id:title+'top',name:'Top',lengthIn:72,widthIn:24,count:1}]);
   const quote=useQuoteStore.getState().quotes.find((q:any)=>q.id===id);
   const line=quote.lines.find((l:any)=>l.sectionId===area);
   store.updateLine(id,line.id,{rate:44,internalCost:100});
   store.updateSection(id,area,{scope:{...quote.sections.find((s:any)=>s.id===area).scope,
    takeoffMaterial:'QC Quartz',slabAreaOverrideSf:20,
    ...(title==='Bath'?{shopCostOverride:175,installCostRateSf:0}:{})}});
  }
  useNavigationStore.getState().openQuote(id);
  return id;
 });
 const state=()=>page.evaluate(async id=>{
  const p='/src/store/quoteStore.ts',t='/src/types/quote.ts';
  const {useQuoteStore}=await import(p),{quoteTotal}=await import(t);
  const store=useQuoteStore.getState(),q=store.quotes.find((q:any)=>q.id===id);
  return {total:quoteTotal(q),lines:q.lines,areaIds:q.sections.map((s:any)=>s.id),scopes:q.sections.map((s:any)=>s.scope),
   undo:store.undoStacks[id]?.length??0};
 },id);
 const panel=await pricingReview(page);
 const before=await state();
 expect(before.total).toBe(1056);
 const stage=page.getByRole('region',{name:'Costs and margin',exact:true});
 const jumps=stage.getByRole('navigation',{name:'Jump to cost review section'});
 await expect(jumps.getByRole('button')).toHaveText(['Quote totals','Materials & slabs','Area costs','Estimating tools']);
 const groups=await stage.locator('.qqr-cost-target').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')));
 expect(groups).toEqual(['Quote totals','Materials and slabs','Area costs','Estimating tools']);
 expect(await jumps.evaluate(nav=>nav.scrollWidth<=nav.clientWidth+1)).toBe(true);
 const layout=await jumps.evaluate(nav=>({
  viewport:document.documentElement.clientWidth,
  pageWidth:document.documentElement.scrollWidth,
  targets:[...nav.querySelectorAll('button')].map(button=>{
   const rect=button.getBoundingClientRect();
   return {height:rect.height,left:rect.left,right:rect.right};
  }),
 }));
 expect(layout.pageWidth).toBeLessThanOrEqual(layout.viewport+1);
 for(const target of layout.targets){
  expect(target.left).toBeGreaterThanOrEqual(0);
  expect(target.right).toBeLessThanOrEqual(layout.viewport+1);
  if(info.project.name.startsWith('phone'))expect(target.height).toBeGreaterThanOrEqual(44);
 }
 await jumps.getByRole('button',{name:'Area costs',exact:true}).press('Enter');
 await expect(stage.getByRole('group',{name:'Area costs',exact:true})).toBeFocused();
 await expect(stage.getByRole('button',{name:'Edit costs for Kitchen'})).toBeVisible();
 await jumps.getByRole('button',{name:'Estimating tools',exact:true}).click();
 await expect(stage.getByRole('region',{name:'Estimating tools',exact:true})).toBeFocused();
 await expect(stage.getByText('Sourcing alternatives',{exact:true})).toBeVisible();
 await expect(stage.getByText('Multifamily rollup',{exact:true})).toHaveCount(0);
 await jumps.getByRole('button',{name:'Materials & slabs',exact:true}).click();
 await expect(stage.getByRole('group',{name:'Materials and slabs',exact:true})).toBeFocused();
 expect(await state()).toEqual(before);
 const material=page.getByRole('region',{name:'Material and slab totals'});
 const quartz=material.getByRole('row').filter({hasText:'QC Quartz'});
 await expect(quartz.getByRole('cell',{name:'24.00',exact:true})).toBeVisible();
 await expect(quartz.getByRole('cell',{name:'2',exact:true})).toBeVisible();
 await expect(panel.getByText('Cost estimate incomplete')).toBeVisible();
 await panel.getByRole('button',{name:'Preview baseline',exact:true}).click();
 await expect(panel.getByRole('spinbutton',{name:'Shop / fabrication $/SF'})).toHaveValue('14.50');
 await expect(panel.getByRole('spinbutton',{name:'Installation $/SF'})).toHaveValue('5.00');
 await expect(panel.getByText('Estimated with baseline')).toBeVisible();
 await expect(panel.getByRole('row',{name:/^Current quote/})).toContainText('$1,056.00');
 await expect(panel.getByRole('row',{name:/^Current quote/})).toContainText('42.3%');
 await expect(panel.getByTestId('quote-project-margin')).toHaveText('42.3%');
 await panel.getByRole('spinbutton',{name:'Scenario target gross margin percent'}).fill('40');
 await expect(panel.getByTestId('quote-target-sales')).toHaveText('$1,015.00');
 await expect(panel.getByRole('row',{name:/^Target margin/})).toContainText('$1,015.00');
 expect(await state()).toEqual(before);
 await panel.getByRole('spinbutton',{name:'Shop / fabrication $/SF'}).fill('15');
 await expect(panel.getByRole('row',{name:/^Current quote/})).toContainText('41.8%');
 expect(await state()).toEqual(before);
 await panel.getByRole('button',{name:'Save missing costs',exact:true}).click();
 await expect(panel.getByRole('status')).toContainText('Saved missing production rates in 1 area');
 const after=await state();
 expect(after.lines).toEqual(before.lines);
 expect(after.scopes[0]).toMatchObject({shopCostRateSf:15,installCostRateSf:5});
 expect(after.scopes[1]).toEqual(before.scopes[1]);
 expect(after.undo).toBe(before.undo+1);
 await panel.getByRole('button',{name:'Undo production costs',exact:true}).click();
 expect((await state()).scopes).toEqual(before.scopes);
 await expect(panel.getByText('Cost estimate incomplete')).toBeVisible();
 await panel.getByRole('button',{name:'Preview baseline',exact:true}).click();
 await panel.getByRole('button',{name:'Save missing costs',exact:true}).click();
 const review=page.getByRole('region',{name:'Saved area costs'});
 await review.getByRole('button',{name:'Edit costs for Kitchen'}).click();
 const costForm=review.getByRole('form',{name:'Costs for Kitchen'});
 await costForm.getByRole('spinbutton',{name:'Installation $/SF'}).fill('6');
 await costForm.getByRole('spinbutton',{name:'Material buying total override'}).fill('110');
 await costForm.getByRole('button',{name:'Save costs',exact:true}).click();
 let edited=await state();
 expect(edited.total).toBe(before.total);
 expect(edited.scopes[0].installCostRateSf).toBe(6);
 expect(edited.lines.find((line:any)=>line.sectionId===edited.areaIds[0]&&line.quantitySource?.field==='countertopSf').internalCost).toBe(110);
 await review.getByRole('button',{name:'Undo cost edit',exact:true}).click();
 expect((await state()).scopes[0].installCostRateSf).toBe(5);
 const undone=await state();
 expect(undone.lines.find((line:any)=>line.sectionId===undone.areaIds[0]&&line.quantitySource?.field==='countertopSf').internalCost).toBe(100);
 await page.reload();
 await expect.poll(async()=>{try{return (await state()).scopes[0]?.shopCostRateSf;}catch{return null;}}).toBe(15);
 expect((await state()).total).toBe(before.total);
});
