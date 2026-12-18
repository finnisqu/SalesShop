import {expect,test,type Page} from '@playwright/test';

async function createDeal(page:Page, title:string) {
  await page.goto('/connections');
  await page.getByRole('button',{name:/^\+ Deal/}).click({timeout:15000});
  const form=page.getByRole('dialog',{name:'Quick create deal'});
  await form.getByRole('textbox',{name:'Deal name'}).fill(title);
  await form.getByRole('button',{name:'Create deal',exact:true}).click();
  await expect(form).toBeHidden();
  await page.getByRole('button',{name:'Preview deal '+title,exact:true}).click({timeout:15000});
  await page.getByRole('button',{name:/Go to page|Full page/}).click({timeout:15000});
  await expect(page).toHaveURL(/\/connections\/deals\/project_/);
  return page.url();
}

test('Project Actions on a Deal support scoped templates, deadlines, completion and one linked Task',async ({page})=>{
  await page.addInitScript(()=>sessionStorage.setItem('salesshop-connections-tab-v1','deals'));
  const first=await createDeal(page,'Project Actions QC A');
  const tab=page.getByRole('tab',{name:'Project Actions',exact:true});
  const panel=page.getByRole('tabpanel',{name:'Project Actions',exact:true});
  await tab.click();
  await expect(panel.getByText('No milestones yet.')).toBeVisible();
  await panel.getByRole('button',{name:'Add phase checklist'}).click();
  await panel.getByRole('textbox',{name:'Phase name'}).fill('Phase 1');
  await panel.getByRole('button',{name:'Add starter milestones'}).click();
  await expect(panel.getByRole('checkbox',{name:'Complete Phase 1: Order material'})).toBeVisible();
  await panel.getByRole('button',{name:'Add phase checklist'}).click();
  await panel.getByRole('textbox',{name:'Phase name'}).fill('phase 1');
  await panel.getByRole('button',{name:'Add starter milestones'}).click();
  await expect(panel.getByRole('checkbox')).toHaveCount(2);

  await panel.getByRole('button',{name:'Add building checklist'}).click();
  await panel.getByRole('textbox',{name:'Building name'}).fill('Building 5');
  await panel.getByRole('button',{name:'Add starter milestones'}).click();
  const install='Building 5: Install countertops';
  await panel.getByRole('button',{name:'Edit '+install}).click();
  await panel.getByLabel('Due date').fill('2020-04-16');
  const form=panel.getByRole('form',{name:'Edit milestone'});
  const more=form.getByRole('button',{name:'More details'});
  const notes=form.getByRole('textbox',{name:'Notes'});
  await expect(notes).toBeHidden();
  await more.click();
  await notes.fill('Confirm cabinets are ready.');
  await more.click();
  await expect(notes).toBeHidden();
  await more.click();
  await expect(notes).toHaveValue('Confirm cabinets are ready.');
  await more.click();
  await panel.getByRole('button',{name:'Save milestone'}).click();
  await expect(panel.locator('.project-action-next')).toContainText(install);
  await expect(panel.locator('.project-action-next')).toContainText('Overdue');

  await panel.getByRole('button',{name:'Add task for '+install}).click();
  await expect(panel.getByRole('button',{name:'Open task for '+install})).toBeVisible();
  await expect(panel.getByRole('button',{name:'Add task for '+install})).toHaveCount(0);
  await page.getByRole('tab',{name:'Tasks',exact:true}).click();
  const taskPanel=page.getByRole('tabpanel',{name:'Tasks',exact:true});
  await expect(taskPanel.getByText(install,{exact:true})).toHaveCount(1);
  await tab.click();
  await panel.getByRole('checkbox',{name:'Complete '+install}).click();
  await expect(panel.locator('.project-action-next')).toContainText('Phase 1: Order material');
  await panel.getByRole('button',{name:'Show completed (1)'}).click();
  await expect(panel.getByRole('checkbox',{name:'Complete '+install})).toBeChecked();
  await page.reload();
  await tab.click();
  await panel.getByRole('button',{name:'Show completed (1)'}).click();
  await expect(panel.getByText('Confirm cabinets are ready.')).toBeVisible();
  await expect(panel.getByRole('checkbox',{name:'Complete '+install})).toBeChecked();
  await expect(panel.getByRole('button',{name:'Open task for '+install})).toBeVisible();

  await createDeal(page,'Project Actions QC B');
  await tab.click();
  await expect(panel.getByText('No milestones yet.')).toBeVisible();
  await page.goto(first);
  await tab.click();
  await expect(panel.locator('.project-action-next')).toContainText('Phase 1: Order material');
  await expect(panel.getByRole('checkbox',{name:'Complete Building 5: Invoice customer'})).toBeVisible();
  await expect(panel.getByRole('checkbox',{name:'Complete Building 5: Pay installer'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
