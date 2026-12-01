import {test,expect} from '@playwright/test';

// A local-only browser check, separate from mocked private cloud sync tests.
test('A new due Task survives a browser reload on HOME',async({page},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Desktop/mobile task QC');
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.locator('.sales-home .quick-create-launcher').click();
 const menu=page.getByRole('dialog',{name:'Create in SalesShop'});
 await menu.getByRole('button',{name:/New Task/}).click();
 const editor=page.getByRole('dialog',{name:/Edit task/});
 await editor.getByRole('textbox',{name:'Task title'}).fill('Synthetic persistent task 20499');
 const today=await page.evaluate(()=>{
  const date=new Date();
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
 });
 await editor.getByLabel('Due date').fill(today);
 await editor.getByRole('button',{name:'Save task'}).click();
 const task=page.locator('.sales-calendar-agenda').getByRole('button',{name:/Synthetic persistent task 20499/});
 await expect(task).toBeVisible();
 await page.reload();
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await expect(task).toBeVisible();
});
