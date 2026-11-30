import {test,expect,type Page} from '@playwright/test';

async function chooseCatalogSection(page:Page,name:string){
 const catalog=page.locator('.catalog-workspace');
 const mobile=catalog.locator('.ss-mobile-tab-picker summary');
 if(await mobile.isVisible()){
  await mobile.click();
  await catalog.locator('.ss-mobile-tab-menu').getByRole('button',{name,exact:true}).click();
 }else{
  await catalog.getByRole('navigation',{name:'Catalog sections'}).getByRole('button',{name,exact:true}).click();
 }
}

test('Catalog routes all five current worktables and clears old search on changing sections',async({page})=>{
 await page.goto('/catalog/materials');
 const catalog=page.locator('.catalog-workspace');
 await expect(catalog.locator('.materials-workspace')).toBeVisible();
 const sections=[
  ['Sinks','.sinks-product-worktable'],
  ['Other','.catalog-other-worktable'],
  ['Rates','.rates-workspace'],
  ['Tags','.catalog-tags-workspace'],
  ['Materials','.materials-workspace'],
 ] as const;
 for(const [label,selector] of sections){
  await chooseCatalogSection(page,label);
  await expect(catalog.locator(selector)).toBeVisible();
  await expect(page).toHaveURL(new RegExp('/catalog/'+label.toLowerCase()+'$'));
 }
 await chooseCatalogSection(page,'Sinks');
 const search=catalog.getByRole('searchbox',{name:'Search Catalog'});
 if(!(await search.isVisible()))await catalog.getByRole('button',{name:'Search Catalog',exact:true}).click();
 await search.fill('ZZZ-no-such-catalog-sink-93823');
 const table=catalog.locator('.sinks-product-worktable');
 await expect(table.locator('.ss-worktable-page-count')).toHaveText('0–0 of 0');
 await expect(table.getByRole('button',{name:'Previous Sinks page'})).toBeDisabled();
 await expect(table.getByRole('button',{name:'Next Sinks page'})).toBeDisabled();
 const size=table.getByRole('combobox',{name:'Sinks per page'});
 await expect(size).toBeEnabled();
 await size.selectOption('25');
 await expect(size).toHaveValue('25');
 await chooseCatalogSection(page,'Other');
 await expect(catalog.locator('.catalog-other-worktable')).toBeVisible();
 if(!(await search.isVisible()))await catalog.getByRole('button',{name:'Search Catalog',exact:true}).click();
 await expect(search).toHaveValue('');
});

test('legacy Supplier Catalog link opens Records and does not bounce when returning to Catalog',async({page})=>{
 await page.goto('/catalog/suppliers');
 await expect(page.locator('.connections-suppliers-host')).toBeVisible();
 await expect(page).toHaveURL(/\/connections$/);
 await page.goto('/catalog');
 await expect(page.locator('.catalog-workspace .materials-workspace')).toBeVisible();
});
