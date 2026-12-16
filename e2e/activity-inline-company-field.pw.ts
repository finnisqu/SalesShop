import {test,expect} from '@playwright/test';
import {openInlineActivityCreator} from './helpers/logActivityCreate';

test('Person Company is directly searchable, beside Name on desktop, and replaceable with the pencil',async({page})=>{
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await page.getByRole('button',{name:'Log Activity',exact:true}).click();
 const activity=page.getByRole('dialog',{name:'Log Activity',exact:true});
 const person=await openInlineActivityCreator(page,activity,'Person','Company field fixture');
 const ids=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return {a:useCrmStore.getState().resolveCompany('Juniper Fixture Company','customer'),
   b:useCrmStore.getState().resolveCompany('Maple Fixture Company','customer')};
 });
 const name=person.getByRole('textbox',{name:'Full name',exact:true});
 const company=person.getByRole('group',{name:'Company for new record'});
 const search=company.getByRole('searchbox',{name:'Company (optional)',exact:true});
 const panel=company.getByRole('group',{name:'Add Company',exact:true});
 const pencil=company.getByRole('button',{name:'Change company',exact:true});
 await expect(company.getByRole('button',{name:'Find company',exact:true})).toHaveCount(0);
 await expect(search).toBeVisible();
 if(page.viewportSize()!.width>760){
  const n=(await name.boundingBox())!,c=(await search.boundingBox())!;
  expect(Math.abs(c.y-n.y)).toBeLessThanOrEqual(2);
  expect(c.x).toBeGreaterThan(n.x);
 }
 await expect(pencil).toHaveCount(0);
 const before=(await person.boundingBox())!.height;
 await search.fill('Juniper Fixture');
 await expect(panel).toHaveCSS('position','fixed');
 expect((await person.boundingBox())!.height).toBeCloseTo(before,0);
 await panel.getByRole('button',{name:'Juniper Fixture Company',exact:true}).click();
 await expect(search).toHaveValue('Juniper Fixture Company');
 await expect(pencil).toBeVisible();
 await pencil.click();
 await expect(search).toBeFocused();
 await search.fill('Maple Fixture');
 await search.press('Escape');
 await expect(search).toHaveValue('Juniper Fixture Company');
 await expect(person).toBeVisible();
 await pencil.click();
 await search.fill('Maple Fixture');
 await panel.getByRole('button',{name:'Maple Fixture Company',exact:true}).click();
 await expect(search).toHaveValue('Maple Fixture Company');
 await pencil.click();
 await panel.getByRole('button',{name:'Leave unassigned',exact:true}).click();
 await expect(search).toHaveValue('');
 await search.fill('Maple Fixture');
 await search.press('Enter');
 await expect(search).toHaveValue('Maple Fixture Company');
 await person.getByRole('button',{name:'Create & link person',exact:true}).click();
 const saved=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().contacts.find(row=>row.name==='Company field fixture')?.companyId;
 });
 expect(saved).toBe(ids.b);
 expect(saved).not.toBe(ids.a);
});
