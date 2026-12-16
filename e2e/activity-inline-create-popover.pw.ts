import {test,expect,type Page,type Locator} from '@playwright/test';
import {openInlineActivityCreator} from './helpers/logActivityCreate';

async function localHome(page:Page){
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
}

async function expectCompanyPopover(page:Page,container:Locator){
 const direct=container.getByRole('searchbox',{name:'Company (optional)',exact:true});
 const field=await direct.isVisible();
 const trigger=field?direct:container.getByRole('button',{name:'Search or create Company',exact:true});
 const before=await container.boundingBox();
 await trigger.click();
 const panel=container.getByRole('group',{name:'Add Company',exact:true});
 const input=field?direct:panel.getByRole('searchbox',{name:'Search or create Company'});
 await expect(input).toBeFocused();
 await expect(panel).toHaveCSS('position','fixed');
 expect(await panel.evaluate(node=>node.matches(':popover-open'))).toBe(true);
 expect((await container.boundingBox())!.height).toBeCloseTo(before!.height,0);
 const bounds=(await panel.boundingBox())!;
 const viewport=page.viewportSize()!;
 expect(bounds.x).toBeGreaterThanOrEqual(0);
 expect(bounds.x+bounds.width).toBeLessThanOrEqual(viewport.width+1);
 expect(bounds.y+bounds.height).toBeLessThanOrEqual(viewport.height+1);
 return {input,panel,trigger};
}

test('Log Activity keeps deal and person fields still when company search opens',async({page},info)=>{
 await localHome(page);
 await page.evaluate(()=>window.dispatchEvent(new CustomEvent('salesshop:open-activity')));
 const activity=page.getByRole('dialog',{name:'Log Activity'});
 const deal=await openInlineActivityCreator(page,activity,'Deal');
 const name=deal.getByRole('textbox',{name:'Deal name'});
 await name.fill('Synthetic Renovation');
 const company=deal.getByRole('group',{name:'Company for new record'});
 const cancel=deal.getByRole('button',{name:'Cancel',exact:true});
 const submit=deal.getByRole('button',{name:'Create & link deal'});
 const companyBox=(await company.locator(':scope > strong').boundingBox())!;
 const labelBox=(await deal.locator(':scope > label').boundingBox())!;
 if(info.project.name==='desktop-1280')expect(Math.abs(companyBox.y-labelBox.y)).toBeLessThanOrEqual(1);
 expect((await cancel.boundingBox())!.height).toBeCloseTo((await submit.boundingBox())!.height,0);
 const {input,panel,trigger}=await expectCompanyPopover(page,deal);
 await input.fill('Synthetic Candidate Company');
 await input.press('Escape');
 await expect(panel).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await expect(activity).toBeVisible();
 await expect(name).toHaveValue('Synthetic Renovation');
 await trigger.click();
 await input.fill('Synthetic Candidate Company');
 await panel.getByRole('button',{name:/Create New Company/}).click();
 await expect(company.getByRole('searchbox',{name:'Company (optional)',exact:true})).toHaveValue('Synthetic Candidate Company');
 await cancel.click();
 await expect(deal).toHaveCount(0);
 await expect(activity.getByRole('combobox',{name:'Search related records'})).toBeFocused();

 const person=await openInlineActivityCreator(page,activity,'Person');
 const popover=await expectCompanyPopover(page,person);
 await activity.getByRole('heading',{name:'Log Activity',exact:true}).click();
 await expect(popover.panel).toHaveCount(0);
 await expect(activity).toBeVisible();
 // Close the unsaved Person before choosing the next record type.
 await person.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(person).toHaveCount(0);

 const companyCreate=await openInlineActivityCreator(page,activity,'Company');
 await expect(companyCreate.getByRole('textbox',{name:'Company name'})).toBeFocused();
 await companyCreate.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(activity.getByRole('combobox',{name:'Search related records'})).toBeFocused();

 const created=await page.evaluate(async()=>{
  const path='/src/store/crmStore.ts';
  const {useCrmStore}=await import(path);
  return useCrmStore.getState().companies.some(c=>c.name==='Synthetic Candidate Company');
 });
 expect(created).toBe(false);
});

test('the Task editor uses the same floating create-and-link controls',async({page})=>{
 await localHome(page);
 await page.locator('.sales-home .quick-create-launcher').click();
 await page.getByRole('dialog',{name:'Create in SalesShop'}).getByRole('button',{name:/New Task/}).click();
 const task=page.getByRole('dialog',{name:/Edit task/});
 await task.getByRole('button',{name:/Create and link Person, Company or Deal/}).click();
 await task.getByRole('button',{name:'+ Deal',exact:true}).click();
 const fields=task.getByRole('group',{name:'Create new deal while logging'});
 const {input,panel,trigger}=await expectCompanyPopover(page,fields);
 await input.press('Escape');
 await expect(panel).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await expect(task).toBeVisible();
});


test('Deal quick create keeps More details still and Escape closes only the company picker',async({page})=>{
 await localHome(page);
 await page.goto('/board');
 await expect(page.locator('.connections-workspace')).toBeVisible();
 const mobileSections=page.locator('summary[aria-label^="Records sections, selected"]');
 if(await mobileSections.isVisible())await mobileSections.click();
 await page.getByRole('button',{name:'Deals',exact:true}).click();
 await page.locator('.connections-workspace .ss-workspace-header__primary button').filter({hasText:'+ Deal'}).click();
 const deal=page.getByRole('dialog',{name:'Quick create deal'});
 await deal.getByRole('button',{name:/More details/}).click();
 const details=deal.getByRole('group',{name:'New deal details'});
 const {input,panel,trigger}=await expectCompanyPopover(page,details);
 await input.press('Escape');
 await expect(panel).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await expect(deal).toBeVisible();
});
