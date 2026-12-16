import {test,expect,type Page} from '@playwright/test';

async function openLog(page:Page){
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await page.getByRole('button',{name:'Log Activity',exact:true}).click();
 return page.getByRole('dialog',{name:'Log Activity',exact:true});
}

test('General is the default and the related picker can create and link without leaving the call form',async({page})=>{
 const log=await openLog(page);
 await expect(log.getByRole('button',{name:'General',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(log.getByRole('button',{name:'Call',exact:true})).toHaveAttribute('aria-pressed','false');
 await expect(log.getByRole('button',{name:'+ Deal',exact:true})).toHaveCount(0);
 const search=log.getByRole('combobox',{name:'Search related records'});
 const name='Sunscapes Unified Picker Fixture';
 await search.fill(name);
 const menu=page.getByRole('listbox',{name:'Matching related records'});
 await expect(menu.getByRole('option',{name:/Create new/})).toBeVisible();
 await search.press('Enter');
 const types=page.getByRole('listbox',{name:'Choose a record type'});
 await expect(types.getByRole('option',{name:'Deal',exact:true})).toBeVisible();
 await search.press('Escape');
 await expect(menu).toBeVisible();
 await expect(log).toBeVisible();
 await search.press('Enter');
 await types.getByRole('option',{name:'Deal',exact:true}).click();
 const editor=log.getByRole('group',{name:'Create new deal while logging'});
 await expect(editor.getByRole('textbox',{name:'Deal name'})).toHaveValue(name);
 await editor.getByRole('button',{name:'More details',exact:true}).click();
 await editor.getByLabel('Bid due date').fill('2026-12-29');
 await editor.getByRole('button',{name:'Create & link deal',exact:true}).click();
 await expect(log.getByRole('button',{name:'Remove Deal · '+name,exact:true})).toBeVisible();
 await expect(editor).toHaveCount(0);
 await expect(menu).toHaveCount(0);
 await log.getByRole('button',{name:'Save activity',exact:true}).click();
 await expect(log).toHaveCount(0);
 const saved=await page.evaluate(async title=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  const crm=useCrmStore.getState();
  const deals=crm.projects.filter(row=>row.name===title);
  return {deals,logs:crm.activities.filter(row=>row.type==='manual-touchpoint'&&row.projectId===deals[0]?.id)};
 },name);
 expect(saved.deals).toHaveLength(1);
 expect(saved.deals[0]).toMatchObject({dueDate:'2026-12-29',originalDueDate:'2026-12-29'});
 expect(saved.logs).toHaveLength(1);
 expect(saved.logs[0]).toMatchObject({summary:'Activity with '+name,metadata:{interactionMethod:'general'}});
 await page.getByRole('button',{name:'Log Activity',exact:true}).click();
 await expect(log.getByRole('button',{name:'General',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('link existing and reopen a typed Call without converting it to General',async({page})=>{
 const log=await openLog(page);
 const company='Dover Existing Picker Fixture';
 await page.evaluate(async name=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  useCrmStore.getState().resolveCompany(name,'customer');
 },company);
 await log.getByRole('button',{name:'Call',exact:true}).click();
 const search=log.getByRole('combobox',{name:'Search related records'});
 await search.fill(company);
 await page.getByRole('listbox',{name:'Matching related records'}).getByRole('option',{name:/^Company Dover Existing/}).waitFor();
 await search.press('Enter');
 await expect(log.getByRole('button',{name:'Remove Company · '+company,exact:true})).toBeVisible();
 await page.reload();
 await expect(log.getByRole('button',{name:'Call',exact:true})).toHaveAttribute('aria-pressed','true');
 await expect(log.getByRole('button',{name:'General',exact:true})).toHaveAttribute('aria-pressed','false');
 await search.fill('Cancelled picker fixture');
 await page.getByRole('option',{name:/Create new/}).click();
 await page.getByRole('listbox',{name:'Choose a record type'}).getByRole('option',{name:'Company',exact:true}).click();
 await log.getByRole('textbox',{name:'Company name',exact:true}).press('Escape');
 await expect(log.getByRole('group',{name:'Create new company while logging'})).toHaveCount(0);
 await expect(log.getByRole('button',{name:'Remove Company · Cancelled picker fixture'})).toHaveCount(0);
 await expect(search).toBeFocused();
 expect(await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().companies.some(row=>row.name==='Cancelled picker fixture');
 })).toBe(false);
});
