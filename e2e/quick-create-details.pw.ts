import {test,expect,type Page} from '@playwright/test';

async function openForm(page:Page,mode:'Deal'|'Person'|'Account'){
 await page.getByRole('button',{name:'Quick create',exact:true}).filter({visible:true}).first().click();
 const dialog=page.getByRole('dialog',{name:'Create in SalesShop'});
 await dialog.getByRole('button',{name:new RegExp('^New '+mode)}).click();
 return dialog;
}
test.beforeEach(async({page})=>{
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
});
test('Quick Create saves Deal details and retains them when collapsed',async({page})=>{
 const form=await openForm(page,'Deal');
 const details=form.getByRole('button',{name:'More details',exact:true});
 await expect(details).toHaveAttribute('aria-expanded','false',{timeout:2500});
 await expect(form.getByLabel('Bid due date')).toHaveCount(0);
 await form.getByLabel('Deal name').fill('QC synthetic Sunscapes');
 await details.click();
 await form.getByLabel('Bid due date').fill('2027-02-09');
 await form.getByLabel('Next action').fill('Send pricing to Aaron');
 const due=await form.getByLabel('Bid due date').boundingBox();
 const action=await form.getByRole('button',{name:'Create & open'}).boundingBox();
 expect(due!.y).toBeLessThan(action!.y);
 await details.click();
 await form.getByRole('button',{name:'Create & open'}).click();
 await expect(form).toHaveCount(0);
 await page.reload();
 await expect.poll(()=>page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().projects.find(p=>p.name==='QC synthetic Sunscapes');
 })).toMatchObject({dueDate:'2027-02-09',nextAction:'Send pricing to Aaron'});
});
test('Quick Create saves new Person and Account details and clears abandoned fields',async({page})=>{
 const account=await openForm(page,'Account');
 await account.getByLabel('Account / company name').fill('QC synthetic Builders');
 await account.getByRole('button',{name:'More details'}).click();
 await account.getByLabel('Relationship').selectOption('partner');
 await account.getByLabel('Alternate name').fill('QC Alias');
 await account.getByRole('button',{name:'Create & open'}).click();
 await expect(account).toHaveCount(0);
 // Mobile record detail intentionally hides the global launcher.
 await page.goto('/home');
 const person=await openForm(page,'Person');
 await person.getByRole('button',{name:'More details'}).click();
 await person.getByLabel('Email',{exact:true}).fill('abandoned@example.test');
 await person.getByRole('button',{name:'Back',exact:true}).click();
 await person.getByRole('button',{name:/^New Person/}).click();
 const details=person.getByRole('button',{name:'More details'});
 await expect(details).toHaveAttribute('aria-expanded','false');
 await details.click();
 await expect(person.getByLabel('Email',{exact:true})).toHaveValue('');
 await person.getByLabel('Person name').fill('QC synthetic Contact');
 await person.getByLabel('Email',{exact:true}).fill('bad-email');
 await details.click();
 await person.getByRole('button',{name:'Create & open'}).click();
 await expect(person.getByRole('alert')).toContainText(/email/i);
 await person.getByLabel('Email',{exact:true}).fill('contact@example.test');
 await person.getByLabel('Phone',{exact:true}).fill('555-0100');
 await person.getByLabel('Title / role').fill('Estimator');
 await person.getByRole('button',{name:'Create & open'}).click();
 await expect(person).toHaveCount(0);
 await page.reload();
 await expect.poll(()=>page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  const crm=useCrmStore.getState();
  return {account:crm.companies.find(c=>c.name==='QC synthetic Builders'),
   person:crm.contacts.find(p=>p.name==='QC synthetic Contact')};
 })).toMatchObject({account:{aliases:['QC Alias'],kind:'non-customer'},
  person:{email:'contact@example.test',phone:'555-0100',title:'Estimator'}});
});
test('Quick Create does not overwrite details on an existing Account',async({page})=>{
 await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  useCrmStore.getState().resolveCompany('QC Existing Builders','customer');
 });
 const form=await openForm(page,'Account');
 await form.getByLabel('Account / company name').fill('QC Existing Builders');
 await form.getByRole('button',{name:'More details'}).click();
 await form.getByLabel('Relationship').selectOption('partner');
 await form.getByRole('button',{name:'Create & open'}).click();
 await expect(form.getByRole('alert')).toContainText('Company already exists');
 const matches=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';const {useCrmStore}=await import(path);
  return useCrmStore.getState().companies.filter(c=>c.name==='QC Existing Builders');
 });
 expect(matches).toHaveLength(1);
 expect(matches[0]).toMatchObject({kind:'customer'});
});
