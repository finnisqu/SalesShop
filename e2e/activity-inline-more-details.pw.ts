import {test,expect,type Page} from '@playwright/test';

async function openLog(page:Page){
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.getByRole('button',{name:'Log Activity',exact:true}).click();
 return page.getByRole('dialog',{name:'Log Activity',exact:true});
}

test('Log Activity puts the bid deadline on the new Deal and preserves the unsaved call',async({page})=>{
 const activity=await openLog(page);
 const note='Aaron asked for pricing for this synthetic job.';
 await activity.getByRole('textbox',{name:'Notes (optional)'}).fill(note);
 await activity.getByRole('button',{name:'+ Deal',exact:true}).click();
 const deal=activity.getByRole('group',{name:'Create new deal while logging'});
 const name='Sunscapes synthetic deadline';
 await deal.getByRole('textbox',{name:'Deal name'}).fill(name);
 const more=deal.getByRole('button',{name:'More details',exact:true});
 const date=deal.getByLabel('Bid due date');
 await expect(more).toHaveAttribute('aria-expanded','false');
 await expect(date).toHaveCount(0);
 await more.click();
 await date.fill('2026-12-29');
 await deal.getByLabel('Pipeline').selectOption('commercial');
 await deal.getByRole('textbox',{name:'Next action'}).fill('Send pricing to Aaron');
 await more.click();
 await expect(date).toHaveCount(0);
 await more.click();
 await expect(date).toHaveValue('2026-12-29');
 await expect(deal.getByRole('textbox',{name:'Next action'})).toHaveValue('Send pricing to Aaron');
 await deal.getByRole('button',{name:'Create & link deal'}).click();
 await expect(deal).toHaveCount(0);
 await expect(activity.getByRole('textbox',{name:'Notes (optional)'})).toHaveValue(note);
 await expect(activity.getByRole('button',{name:'Remove Deal · '+name,exact:true})).toBeVisible();
 const read=()=>page.evaluate(async title=>{
  const crmPath='/src/store/crmStore.ts',taskPath='/src/store/personalTaskStore.ts';
  const {useCrmStore}=await import(crmPath),{usePersonalTaskStore}=await import(taskPath);
  const crm=useCrmStore.getState();
  const row=crm.projects.find(entry=>entry.name===title);
  return {
   row, reminders:usePersonalTaskStore.getState().tasks
    .filter(task=>task.sourceObjectId==='deal-submit:'+row?.id)
    .map(task=>({dueDate:task.dueDate,originalDueDate:task.originalDueDate})),
   logged:crm.activities.filter(entry=>entry.type==='manual-touchpoint'&&entry.projectId===row?.id).length,
  };
 },name);
 const expected={row:{name,dueDate:'2026-12-29',originalDueDate:'2026-12-29',pipeline:'commercial',
  nextAction:'Send pricing to Aaron',stage:'Discovery'},
  reminders:[{dueDate:'2026-12-29',originalDueDate:'2026-12-29'}],logged:0};
 await expect.poll(read).toMatchObject(expected);
 await page.reload();
 await expect.poll(read).toMatchObject(expected);
});

test('Company and Person optional details save to the right records and cancel clears unsaved details',async({page})=>{
 const activity=await openLog(page);
 const add=async(kind:'Company'|'Person')=>{
  await activity.getByRole('button',{name:'+ '+kind,exact:true}).click();
  return activity.getByRole('group',{name:'Create new '+kind.toLowerCase()+' while logging'});
 };
 let company=await add('Company');
 const alias=()=>company.getByRole('textbox',{name:'Alternate name'});
 await expect(alias()).toHaveCount(0);
 await company.getByRole('textbox',{name:'Company name'}).fill('Synthetic cancelled company');
 await company.getByRole('button',{name:'More details'}).click();
 await alias().fill('Synthetic unused alias');
 await company.getByRole('button',{name:'Cancel',exact:true}).click();
 company=await add('Company');
 await company.getByRole('textbox',{name:'Company name'}).fill('Synthetic Masonry');
 await company.getByRole('button',{name:'More details'}).click();
 await expect(alias()).toHaveValue('');
 await alias().fill('Sample Masonry Group');
 await company.getByLabel('Relationship').selectOption('partner');
 await company.getByRole('button',{name:'Create & link company'}).click();
 await expect(company).toHaveCount(0);

 company=await add('Company');
 await company.getByRole('textbox',{name:'Company name'}).fill('Synthetic invalid duplicate alias');
 await company.getByRole('button',{name:'More details'}).click();
 await alias().fill('  SAMPLE Masonry GROUP  ');
 await company.getByRole('button',{name:'Create & link company'}).click();
 await expect(company.getByRole('alert')).toHaveText(/alternate name not already attached/i);
 await company.getByRole('button',{name:'Cancel',exact:true}).click();

 const person=await add('Person');
 await person.getByRole('textbox',{name:'Full name'}).fill('Aaron Synthetic');
 await expect(person.getByRole('textbox',{name:'Title / role'})).toHaveCount(0);
 await person.getByRole('button',{name:'More details'}).click();
 await person.getByRole('textbox',{name:'Title / role'}).fill('Estimator');
 await person.getByRole('textbox',{name:'Email'}).fill('aaron@example.test');
 await person.getByRole('textbox',{name:'Phone'}).fill('919-555-0147');
 await person.getByRole('button',{name:'Create & link person'}).click();
 await expect(person).toHaveCount(0);
 const result=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  const crm=useCrmStore.getState();
  return {company:crm.companies.find(row=>row.name==='Synthetic Masonry'),
   cancelled:crm.companies.some(row=>['Synthetic cancelled company','Synthetic invalid duplicate alias'].includes(row.name)),
   person:crm.contacts.find(row=>row.name==='Aaron Synthetic')};
 });
 expect(result).toMatchObject({company:{kind:'non-customer',aliases:['Sample Masonry Group']},cancelled:false,
  person:{title:'Estimator',email:'aaron@example.test',phone:'919-555-0147'}});
});


test('More details shares the action row and reveals its fields above the buttons',async({page})=>{
 const activity=await openLog(page);
 for(const kind of ['Deal','Person','Company']){
  await activity.getByRole('button',{name:'+ '+kind,exact:true}).click();
  const editor=activity.getByRole('group',{name:'Create new '+kind.toLowerCase()+' while logging'});
  const toggle=editor.getByRole('button',{name:'More details',exact:true});
  const cancel=editor.getByRole('button',{name:'Cancel',exact:true});
  const create=editor.getByRole('button',{name:'Create & link '+kind.toLowerCase(),exact:true});
  const panel=editor.getByRole('group',{name:'Optional '+kind.toLowerCase()+' details'});
  const sameRow=async()=>{
   const boxes=await Promise.all([toggle,cancel,create].map(button=>button.boundingBox()));
   expect(boxes.every(Boolean)).toBe(true);
   const [a,b,c]=boxes.map(box=>box!);
   const center=(box:typeof a)=>box.y+box.height/2;
   expect(Math.abs(center(a)-center(b))).toBeLessThanOrEqual(1);
   expect(Math.abs(center(a)-center(c))).toBeLessThanOrEqual(1);
   expect(a.x+a.width).toBeLessThanOrEqual(b.x+1);
   expect(b.x+b.width).toBeLessThanOrEqual(c.x+1);
  };
  await expect(panel).toHaveCount(0);
  await sameRow();
  await toggle.press('Enter');
  await expect(panel).toBeVisible();
  await sameRow();
  const box=(await panel.boundingBox())!;
  expect(box.y+box.height).toBeLessThan((await toggle.boundingBox())!.y);
  await toggle.press('Tab');
  await expect(panel.locator('input,select').first()).toBeFocused();
  await cancel.click();
  await expect(editor).toHaveCount(0);
 }
});
