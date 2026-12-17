import {test,expect} from '@playwright/test';

test('Board create uses an inline More details action and preserves a collapsed due date',async({page})=>{
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/board');
 const mobileSections=page.locator('summary[aria-label^="Records sections, selected"]');
 if(await mobileSections.isVisible())await mobileSections.click();
 await page.getByRole('button',{name:'Deals',exact:true}).click();
 await page.locator('.connections-workspace .ss-workspace-header__primary button').filter({hasText:'+ Deal'}).click();
 const form=page.getByRole('dialog',{name:'Quick create deal'});
 const toggle=form.getByRole('button',{name:'More details',exact:true});
 const cancel=form.getByRole('button',{name:'Cancel',exact:true});
 const submit=form.getByRole('button',{name:'Create deal',exact:true});
 await form.getByLabel('Deal name').fill('Board details fixture');
 await expect(toggle).toHaveAttribute('aria-expanded','false');
 const row=await Promise.all([toggle.boundingBox(),cancel.boundingBox(),submit.boundingBox()]);
 expect(Math.abs(row[0]!.y-row[1]!.y)).toBeLessThanOrEqual(2);
 expect(Math.abs(row[1]!.y-row[2]!.y)).toBeLessThanOrEqual(2);
 await toggle.click();
 await form.getByLabel('Bid due date').fill('2027-04-07');
 const link=await toggle.getAttribute('aria-controls');
 expect(link).toBe(await form.getByRole('group',{name:'New deal details'}).getAttribute('id'));
 await toggle.click();
 await expect(form.getByLabel('Bid due date')).toHaveCount(0);
 await submit.click();
 await expect(form).toHaveCount(0);
 await page.reload();
 await expect.poll(()=>page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().projects.find(row=>row.name==='Board details fixture')?.dueDate;
 })).toBe('2027-04-07');
});
