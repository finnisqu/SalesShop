import {test,expect} from '@playwright/test';
test('Canceling new Person in Records clears the unsaved create fields',async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('/connections');
 const switcher=page.locator('summary[aria-label^="Records sections, selected"]');
 if(await switcher.isVisible())await switcher.click();
 await page.getByRole('button',{name:'People',exact:true}).click();
 const add=page.getByRole('button',{name:/^\+ Person(?: \+)?$/});
 const form=page.getByRole('dialog',{name:'New person',exact:true});
 await add.click();
 await form.getByLabel('Name',{exact:true}).fill('Abandoned fixture');
 await form.getByLabel('Email',{exact:true}).fill('abandoned@example.test');
 await form.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(form).toHaveCount(0);
 await add.click();
 await expect(form.getByLabel('Name',{exact:true})).toHaveValue('',{timeout:1800});
 await expect(form.getByLabel('Email',{exact:true})).toHaveValue('');
});

test('Records Person links a company using the direct picker and saves with only email',async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('/connections');
 const switcher=page.locator('summary[aria-label^="Records sections, selected"]');
 if(await switcher.isVisible())await switcher.click();
 await page.getByRole('button',{name:'People',exact:true}).click();
 const id=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().resolveCompany('Synthetic Records Company','customer');
 });
 await page.getByRole('button',{name:/^\+ Person(?: \+)?$/}).click();
 const form=page.getByRole('dialog',{name:'New person',exact:true});
 const picker=form.getByRole('searchbox',{name:'Company (optional)',exact:true});
 await expect(picker).toBeVisible({timeout:2500});
 await picker.fill('Synthetic Records');
 const panel=form.getByRole('group',{name:'Add Company',exact:true});
 await expect(panel).toHaveCSS('position','fixed');
 await panel.getByRole('button',{name:'Synthetic Records Company',exact:true}).click();
 await expect(form.getByRole('button',{name:'Change company'})).toBeVisible();
 await form.getByLabel('Email',{exact:true}).fill('records-fixture@example.test');
 await form.getByRole('button',{name:'Create & open',exact:true}).click();
 await expect(form).toHaveCount(0);
 await page.reload();
 await expect.poll(()=>page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().contacts.find(p=>p.email==='records-fixture@example.test')?.companyId;
 })).toBe(id);
});

test('Records Company resets an abandoned relationship and keeps Prospect as default',async({page})=>{
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('/connections');
 const switcher=page.locator('summary[aria-label^="Records sections, selected"]');
 if(await switcher.isVisible())await switcher.click();
 await page.getByRole('button',{name:'Companies',exact:true}).click();
 const table=page.getByRole('button',{name:/^Table layout$|^Switch Companies to Table view$/});
 if(await table.isVisible()&&await table.getAttribute('aria-pressed')!=='true')await table.click();
 const add=page.getByRole('button',{name:/^\+ Company(?: \+)?$/});
 const form=page.getByRole('dialog',{name:'New company',exact:true});
 await add.click();
 await form.getByLabel('Relationship').selectOption('partner');
 await form.getByRole('button',{name:'Cancel',exact:true}).click();
 await add.click();
 await expect(form.getByLabel('Relationship')).toHaveValue('prospect');
 await form.getByLabel('Company name').fill('Records Prospect Fixture');
 await form.getByRole('button',{name:'Create & open',exact:true}).click();
 await expect(form).toHaveCount(0);
 await expect.poll(()=>page.evaluate(async()=>{
  const storePath='/src/store/crmStore.ts';const relationshipPath='/src/services/companyRelationship.ts';
  const {useCrmStore}=await import(storePath);
  const {companyRelationship}=await import(relationshipPath);
  const c=useCrmStore.getState().companies.find(c=>c.name==='Records Prospect Fixture');
  return c?companyRelationship(c):null;
 })).toBe('prospect');
});
