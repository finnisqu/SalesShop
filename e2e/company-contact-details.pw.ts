import {test,expect} from '@playwright/test';

test('Company email and main phone can be edited, reloaded and cleared independently of People',async({page},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Local desktop and phone workflow');
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const seed=await page.evaluate(async()=>{
  const crmPath='/src/store/crmStore.ts',navPath='/src/store/navigationStore.ts';
  const {useCrmStore}=await import(crmPath),{useNavigationStore}=await import(navPath);
  const id=useCrmStore.getState().resolveCompany('Synthetic supplier main line');
  const personId=useCrmStore.getState().createContact({name:'Synthetic estimator',companyId:id,
   email:'estimator@example.com',phone:'864-555-0109'});
  useNavigationStore.getState().openCompany(id);
  return {id,personId};
 });
 await expect(page.getByRole('button',{name:'Edit General email',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Edit General email',exact:true}).click();
 await page.getByRole('textbox',{name:'General email',exact:true}).fill('not-an-email');
 await page.getByRole('button',{name:'Save General email',exact:true}).click();
 await expect(page.getByRole('textbox',{name:'General email',exact:true})).toBeVisible();
 await page.getByRole('textbox',{name:'General email',exact:true}).fill('office@example.com');
 await page.getByRole('button',{name:'Save General email',exact:true}).click();
 await page.getByRole('button',{name:'Edit Main phone',exact:true}).click();
 await page.getByRole('textbox',{name:'Main phone',exact:true}).fill('(864) 555-0100 ext. 8');
 await page.getByRole('button',{name:'Save Main phone',exact:true}).click();
 await expect(page.getByRole('link',{name:'Email Synthetic supplier main line'})).toHaveAttribute('href','mailto:office@example.com');
 await expect(page.getByRole('link',{name:'Call Synthetic supplier main line'})).toHaveAttribute('href','tel:8645550100;ext=8');
 await page.reload();
 await expect(page.getByRole('link',{name:'Email Synthetic supplier main line'})).toHaveAttribute('href','mailto:office@example.com');
 await expect(page.getByRole('link',{name:'Call Synthetic supplier main line'})).toHaveAttribute('href','tel:8645550100;ext=8');
 await page.getByRole('button',{name:'Edit General email',exact:true}).click();
 await page.getByRole('textbox',{name:'General email',exact:true}).fill('');
 await page.getByRole('button',{name:'Save General email',exact:true}).click();
 await expect(page.getByRole('link',{name:'Email Synthetic supplier main line'})).toHaveCount(0);
 await page.reload();
 await expect(page.getByRole('link',{name:'Call Synthetic supplier main line'})).toHaveAttribute('href','tel:8645550100;ext=8');
 expect(await page.evaluate(async({id,personId})=>{
  const crmPath='/src/store/crmStore.ts';const {useCrmStore}=await import(crmPath);
  const company=useCrmStore.getState().companies.find(c=>c.id===id);
  const person=useCrmStore.getState().contacts.find(p=>p.id===personId);
  return {companyEmail:company?.email||null,companyPhone:company?.phone,
    personEmail:person?.email,personPhone:person?.phone};
 },seed)).toEqual({companyEmail:null,companyPhone:'(864) 555-0100 ext. 8',
    personEmail:'estimator@example.com',personPhone:'864-555-0109'});
});
