import {test,expect} from '@playwright/test';

// Local-demo only. Create a synthetic record while the index is closed.
test('Global Search finds a newly created record after idle, clear and reopen',async({page},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Desktop/mobile search QC');
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.locator('.sales-home .quick-create-launcher').click();
 const menu=page.getByRole('dialog',{name:'Create in SalesShop'});
 await menu.getByRole('button',{name:/New Deal/}).click();
 await menu.getByRole('textbox',{name:'Deal name'}).fill('Synthetic Search Index 20499');
 await menu.getByRole('button',{name:'Create & open'}).click();
 await expect(page.getByRole('heading',{name:'Synthetic Search Index 20499'})).toBeVisible();
 // Reload HOME to verify the new deal is still searchable after local persistence.
 await page.goto('/home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 const openSearch=async()=>{
  if(info.project.name==='phone-390'){
   await page.getByRole('button',{name:'Open profile and tools'}).click();
   await page.getByRole('group',{name:'Profile and tools'}).getByRole('button',{name:'Search SalesShop'}).click();
  }else await page.locator('.global-search-launcher:visible').click();
 };
 await openSearch();
 const dialog=page.getByRole('dialog',{name:'Search SalesShop'});
 const input=dialog.getByRole('searchbox',{name:'Search SalesShop'});
 await expect(dialog.getByText('Find anything')).toBeVisible();
 await input.fill('no-record-20499');
 await expect(dialog.getByText('No matches')).toBeVisible();
 await input.fill('Synthetic Search Index 20499');
 await expect(dialog.getByRole('button',{name:/Synthetic Search Index 20499/})).toBeVisible();
 await dialog.getByRole('button',{name:'Close search'}).click();
 await openSearch();
 await expect(dialog.getByRole('button',{name:/Synthetic Search Index 20499/})).toBeVisible();
 await input.fill('  ');
 await expect(dialog.getByText('Find anything')).toBeVisible();
 await input.fill('20499');
 await dialog.getByRole('button',{name:/Synthetic Search Index 20499/}).click();
 await expect(dialog).not.toBeVisible();
 await expect(page).toHaveURL(/\/connections\/deals\//);
 await expect(page.getByRole('heading',{name:'Synthetic Search Index 20499'})).toBeVisible();
});
