import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
 // Only local demo; abort every external request including live Supabase.
 await page.route(url=>url.hostname!=='127.0.0.1',route=>route.abort());
 await page.goto('/connections');
 await page.getByRole('button',{name:'+ Company'}).click();
 const form=page.locator('.connections-add-form');
 await form.getByRole('textbox',{name:'Company name'}).fill('QC Synthetic Command Menu');
 await page.getByRole('dialog',{name:'New company'}).getByRole('button',{name:'Create & open'}).click();
 await expect(page.getByRole('heading',{name:'QC Synthetic Command Menu',exact:true})).toBeVisible();
});

test('native command activation, arrows, Escape and Tab preserve focus and confirmation',async({page})=>{
 const trigger=page.locator('summary[aria-label="More record actions"]');
 const panel=page.getByRole('menu',{name:'Record actions'});
 const remove=panel.getByRole('menuitem',{name:'Delete record…'});
 await trigger.focus();
 await trigger.press('ArrowDown');
 await expect(trigger).toHaveAttribute('aria-expanded','true');
 await expect(remove).toBeFocused();
 for(const key of ['ArrowDown','ArrowUp','Home','End']){
  await remove.press(key);await expect(remove).toBeFocused();
 }
 await remove.press('Escape');
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(trigger).toBeFocused();
 await trigger.press('ArrowUp');
 await expect(remove).toBeFocused();
 let confirmations=0;
 page.on('dialog',async dialog=>{confirmations++;await dialog.dismiss();});
 await remove.press('Enter');
 await expect.poll(()=>confirmations).toBe(1);
 await expect(remove).toBeVisible();
 await remove.press('Space');
 await expect.poll(()=>confirmations).toBe(2);
 await expect(remove).toBeVisible();
 await expect(page.getByRole('heading',{name:'QC Synthetic Command Menu',exact:true})).toBeVisible();
 await remove.press('Tab');
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(panel).toBeHidden();
 await expect(page.getByRole('button',{name:'Log Activity',exact:true})).toBeFocused();
 await trigger.click();
 await expect(remove).toBeFocused();
 await remove.press('Shift+Tab');
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(panel).toBeHidden();
 await expect(trigger).not.toBeFocused();
 await trigger.click();
 await expect(remove).toBeFocused();
 await page.getByRole('heading',{name:'QC Synthetic Command Menu',exact:true}).click();
 await expect(trigger).toHaveAttribute('aria-expanded','false');
 await expect(trigger).not.toBeFocused();
});

test('rejected deletion still announces the relationship guard and permits retry',async({page})=>{
 // Seed only the synthetic local record; exercise the real deletion action and real relationship check.
 const linked=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  const crm=useCrmStore.getState();
  const company=crm.companies.find((c:{name:string})=>c.name==='QC Synthetic Command Menu');
  if(!company)throw new Error('Synthetic company fixture missing');
  return crm.createContact({name:'QC linked Person',companyId:company.id});
 });
 expect(linked).toBeTruthy();
 const trigger=page.locator('summary[aria-label="More record actions"]');
 const panel=page.getByRole('menu',{name:'Record actions'});
 let count=0;
 page.on('dialog',async dialog=>{count++;await dialog.accept();});
 await trigger.click();
 for(let attempt=1;attempt<=2;attempt++){
  await panel.getByRole('menuitem',{name:'Delete record…'}).click();
  await expect(panel.getByRole('alert')).toContainText('This company still has People, Deals, or Activities linked to it.');
  await expect.poll(()=>count).toBe(attempt);
 }
 await expect(page.getByRole('heading',{name:'QC Synthetic Command Menu',exact:true})).toBeVisible();
});
