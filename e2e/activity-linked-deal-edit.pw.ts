import {test,expect} from '@playwright/test';

test('Log Activity restores larger types, searches across records, and edits only the chosen linked Deal',async({page})=>{
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  const {createProject}=useCrmStore.getState();
  return [createProject('Sunscapes schedule fixture','Discovery',{dueDate:'2026-12-22'}),createProject('Other schedule fixture','Discovery',{dueDate:'2026-12-23'})];
 });
 await page.getByRole('button',{name:'Log Activity',exact:true}).click();
 const log=page.getByRole('dialog',{name:'Log Activity',exact:true});
 await expect(log.getByRole('combobox',{name:'Related record type'})).toHaveCount(0);
 const call=log.getByRole('button',{name:'Call',exact:true});
 expect((await call.boundingBox())?.height).toBeGreaterThanOrEqual(60);
 expect((await call.locator('svg').boundingBox())?.width).toBeGreaterThanOrEqual(20);
 await call.click();
 const notes=log.getByRole('textbox',{name:'Notes (optional)'});
 await notes.fill('GC moved bid out one week');
 const search=log.getByRole('combobox',{name:'Search related records'});
 for(const name of ['Sunscapes schedule fixture','Other schedule fixture']){
  await search.fill(name);
  await page.getByRole('option',{name:'Deal '+name,exact:true}).click();
 }
 await log.getByRole('button',{name:'Edit linked Deal',exact:true}).click();
 const editor=log.getByRole('group',{name:'Edit linked Deal',exact:true});
 await editor.getByLabel('Related Deal').selectOption({label:'Sunscapes schedule fixture'});
 await editor.getByLabel('Property to edit').selectOption('dueDate');
 await expect(editor.getByText('Current: Dec 22, 2026',{exact:true})).toBeVisible();
 const due=editor.getByLabel('New bid due date');
 await due.fill('2026-12-29');
 await due.press('Escape');
 await expect(editor).toHaveCount(0);
 await expect(log).toBeVisible();
 const deadlines=()=>page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  return useCrmStore.getState().projects.filter(x=>x.name.endsWith('schedule fixture'));
 });
 expect((await deadlines()).map(p=>p.dueDate).sort()).toEqual(['2026-12-22','2026-12-23']);
 await log.getByRole('button',{name:'Edit linked Deal',exact:true}).click();
 await editor.getByLabel('Related Deal').selectOption({label:'Sunscapes schedule fixture'});
 await editor.getByLabel('Property to edit').selectOption('dueDate');
 await due.fill('2026-12-29');
 await editor.getByRole('button',{name:'Save Deal change',exact:true}).click();
 await expect(log.getByText('Bid due date updated for Sunscapes schedule fixture.',{exact:true})).toBeVisible();
 await expect(notes).toHaveValue('GC moved bid out one week');
 await expect(call).toHaveAttribute('aria-pressed','true');
 const records=await deadlines();
 expect(records.find(p=>p.name.startsWith('Sunscapes'))).toMatchObject({
  dueDate:'2026-12-29',originalDueDate:'2026-12-22',dueDateHistory:[{from:'2026-12-22',to:'2026-12-29',responsibility:'neutral'}]});
 expect(records.find(p=>p.name.startsWith('Other'))?.dueDate).toBe('2026-12-23');
 await log.getByRole('button',{name:'Edit linked Deal',exact:true}).click();
 await editor.getByLabel('Related Deal').selectOption({label:'Other schedule fixture'});
 await editor.getByLabel('Property to edit').selectOption('dueDate');
 await due.fill('2026-12-31');
 await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  const crm=useCrmStore.getState();
  const other=crm.projects.find(row=>row.name==='Other schedule fixture')!;
  crm.updateProject(other.id,{dueDate:'2026-12-24'});
 });
 await editor.getByRole('button',{name:'Save Deal change',exact:true}).click();
 await expect(editor.getByRole('alert')).toContainText('changed while you were editing');
 expect((await deadlines()).find(p=>p.name.startsWith('Other'))?.dueDate).toBe('2026-12-24');
 await editor.getByLabel('Property to edit').selectOption('nextAction');
 await expect(editor.getByText('Current: Not set')).toBeVisible();
 await editor.getByLabel('New next action').fill('Send revised pricing');
 await editor.getByRole('button',{name:'Save Deal change',exact:true}).click();
 await expect(log.getByText('Next action updated for Other schedule fixture.')).toBeVisible();
 await log.getByRole('button',{name:'Discard draft',exact:true}).click();
 await expect(log).toHaveCount(0);
 await page.reload();
 await expect.poll(async()=>(await deadlines()).find(p=>p.name.startsWith('Sunscapes'))?.dueDate).toBe('2026-12-29');
 expect((await deadlines()).find(p=>p.name.startsWith('Other'))?.nextAction).toBe('Send revised pricing');
});
