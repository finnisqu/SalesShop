import {test,expect,type Page} from '@playwright/test';

const targeted=(name:string)=>['phone-390','desktop-1280'].includes(name);
async function localOnly(page:Page){
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
}

test('Complete + Log renames follow-up with recovery and no duplicate activity',async({page},info)=>{
 test.skip(!targeted(info.project.name),'Local desktop and phone workflow');
 await localOnly(page);
 const seed=await page.evaluate(async()=>{
  const crmPath='/src/store/crmStore.ts',taskPath='/src/store/personalTaskStore.ts';
  const {useCrmStore}=await import(crmPath),{usePersonalTaskStore}=await import(taskPath);
  const dealId=useCrmStore.getState().createProject('Synthetic task chain', 'Discovery');
  const taskId=usePersonalTaskStore.getState().createTask('Call builder',{
   type:'call',associations:[{type:'project',id:dealId,label:'Deal · Synthetic task chain'}],
  });
  window.dispatchEvent(new CustomEvent('salesshop:open-activity',{detail:{taskId,planFollowUp:true}}));
  return {taskId,dealId};
 });
 const dialog=page.getByRole('dialog',{name:'Log Activity'});
 await expect(dialog.getByLabel('Follow-up task title')).toHaveValue('Follow up · Synthetic task chain');
 await dialog.getByLabel('Follow-up task title').fill('Send updated drawings');
 await page.reload();
 await expect(dialog.getByLabel('Follow-up task title')).toHaveValue('Send updated drawings');
 await dialog.getByRole('button',{name:'Log & complete task'}).click();
 await expect(dialog).toHaveCount(0);
 const result=await page.evaluate(async({taskId,dealId})=>{
  const taskPath='/src/store/personalTaskStore.ts',crmPath='/src/store/crmStore.ts';
  const {usePersonalTaskStore}=await import(taskPath),{useCrmStore}=await import(crmPath);
  const tasks=usePersonalTaskStore.getState().tasks;
  return {done:tasks.find(t=>t.id===taskId)?.status,
   next:tasks.filter(t=>t.title==='Send updated drawings').map(t=>({title:t.title,status:t.status,deal:t.associations?.find(a=>a.type==='project')?.id})),
   logged:useCrmStore.getState().activities.filter(a=>a.type==='manual-touchpoint'&&a.projectId===dealId).length};
 },seed);
 expect(result).toEqual({done:'completed',next:[{title:'Send updated drawings',status:'open',deal:seed.dealId}],logged:1});
});

test('Takeoffs can add Areas without changing tabs and the draft toolbar aligns',async({page},info)=>{
 test.skip(!targeted(info.project.name),'Local desktop and phone workflow');
 await localOnly(page);
 const id=await page.evaluate(async()=>{
  const path='/src/store/quoteStore.ts',navPath='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(path),{useNavigationStore}=await import(navPath);
  const id=useQuoteStore.getState().createQuote({title:'December workflow check'});
  useNavigationStore.getState().openQuote(id);return id;
 });
 await expect(page).toHaveURL(new RegExp('/quotes/'+id));
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const worksheet=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await worksheet.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await worksheet.getByRole('button',{name:/^Takeoffs/}).click();
 await worksheet.getByRole('button',{name:'+ Area',exact:true}).click();
 await expect(worksheet.getByRole('button',{name:/^Takeoffs/})).toHaveAttribute('aria-current','page');
 await expect(worksheet.getByRole('button',{name:/^Areas/})).toContainText('1');
 if(info.project.name==='desktop-1280'){
  const more=await worksheet.getByRole('button',{name:'More Build Quote tools'}).boundingBox();
  const technical=await worksheet.getByRole('button',{name:/Technical columns/}).boundingBox();
  expect(technical!.x).toBeGreaterThan(more!.x);
  const tab=await page.locator('.ss-working-quote-tab').boundingBox();
  const tools=await page.locator('.app-primary-actions').boundingBox();
  expect(Math.abs((tab!.y+tab!.height/2)-(tools!.y+tools!.height/2))).toBeLessThanOrEqual(5);
 }
 expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(8);
});

test('Material buying evidence is visible from the Area summary',async({page},info)=>{
 test.skip(!targeted(info.project.name),'Local desktop and phone workflow');
 await localOnly(page);
 await page.evaluate(async()=>{
  const quotePath='/src/store/quoteStore.ts',navPath='/src/store/navigationStore.ts';
  const {useQuoteStore}=await import(quotePath),{useNavigationStore}=await import(navPath);
  const store=useQuoteStore.getState(),id=store.createQuote({title:'Synthetic buying cost'});
  const area=store.addSection(id);
  store.updateSection(id,area,{scope:{takeoffMaterial:'Aged stone',takeoffMaterialReference:{
   materialId:'synthetic-mat',sourceCostPerSf:12.5,snapshot:{costPerSf:12.5,sourceEffectiveDate:'2025-05-01'}
  }}});
  useNavigationStore.getState().openQuote(id);
 });
 const beta=page.getByRole('main',{name:'Quotes mobile beta'});
 const worksheet=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await worksheet.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await expect(beta.locator('.ss-material-buying-evidence.is-compact')).toBeVisible();
 await expect(beta.locator('.ss-material-buying-evidence.is-compact')).toContainText('$12.50/SF buy');
 await expect(beta.locator('.ss-material-buying-evidence.is-compact')).toContainText('2025-05-01 · Verify');
 expect(await beta.locator('.ss-material-buying-evidence.is-compact').evaluate(el=>{const b=el.getBoundingClientRect(),c=el.closest('.qqs-cell')!.getBoundingClientRect();return b.bottom<=c.bottom+1;})).toBe(true);
});
