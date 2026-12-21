import {test,expect} from '@playwright/test';

test('Task optional details expand above actions and survive collapse and reopening',async({page})=>{
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const openTask=async()=>{
  await page.locator('.sales-home .quick-create-launcher').click();
  await page.getByRole('dialog',{name:'Create in SalesShop'}).getByRole('button',{name:/New Task/}).click();
 };
 await openTask();
 const editor=page.getByRole('dialog',{name:/Edit task/});
 const title=editor.getByRole('textbox',{name:'Task title'});
 const notes=editor.getByRole('textbox',{name:'Notes',exact:true});
 const more=editor.getByRole('button',{name:'More details'});
 await expect(title).toBeVisible();
 await expect(editor.getByLabel('Current due date')).toBeVisible();
 await expect(more).toHaveAttribute('aria-expanded','false');
 await expect(notes).toBeHidden();
 await title.fill('Synthetic Task form regression');
 await more.click();
 await expect(notes).toBeVisible();
 expect(await notes.evaluate((field)=>Boolean(field.compareDocumentPosition(field.closest('form')!.querySelector('footer')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
 await notes.fill('Retain optional draft content');
 await more.click();
 await expect(notes).toBeHidden();
 await editor.getByRole('button',{name:'Close',exact:true}).click();
 await openTask();
 await expect(title).toHaveValue('Synthetic Task form regression');
 await more.click();
 await expect(notes).toHaveValue('Retain optional draft content');
 await editor.getByRole('button',{name:'Discard draft'}).click();
 await openTask();
 await expect(title).toHaveValue('');
 await more.click();
 await expect(notes).toHaveValue('');
});
