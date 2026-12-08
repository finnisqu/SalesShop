import {expect,test,type Page} from '@playwright/test';

const catalogModule='**/src/components/CatalogWorkspace.tsx*';
const viewports=['desktop-1280','phone-390'];

async function prepare(page:Page,baseURL:string){
 const origin=new URL(baseURL).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin
  ?route.continue():route.abort());
}

async function navigate(page:Page,name:'Home'|'Catalog'){
 const menu=page.getByRole('button',{name:'Open SalesShop navigation'});
 if(await menu.isVisible())await menu.click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name,exact:true}).click();
}

test('Catalog does not load on Home and opens as soon as its module arrives',async({page,baseURL},info)=>{
 test.skip(!viewports.includes(info.project.name));
 await prepare(page,baseURL!);
 let requests=0;
 let release!:()=>void;
 const blocked=new Promise<void>(resolve=>{release=resolve;});
 await page.route(catalogModule,async route=>{requests++;await blocked;await route.continue();});
 try{
  await page.goto('/home',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.sales-app.view-home')).toBeVisible();
  expect(requests).toBe(0);
  await navigate(page,'Catalog');
  await expect(page.getByRole('status').filter({hasText:'Opening Catalog'})).toBeVisible();
  await expect(page.locator('.catalog-workspace')).toHaveCount(0);
  await expect.poll(()=>requests).toBe(1);
 }finally{release();}
 await expect(page.locator('.catalog-workspace .materials-workspace')).toBeVisible();
 await navigate(page,'Home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
});

test('failed Catalog module leaves navigation working, and a reload can recover',async({page,baseURL},info)=>{
 test.skip(!viewports.includes(info.project.name));
 await prepare(page,baseURL!);
 await page.route(catalogModule,route=>route.abort('failed'));
 await page.goto('/catalog/sinks');
 await expect(page.getByRole('alert').filter({hasText:'Catalog couldn’t open'})).toBeVisible();
 await navigate(page,'Home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.unroute(catalogModule);
 await page.goto('/catalog/sinks');
 await expect(page.locator('.catalog-workspace .sinks-product-worktable')).toBeVisible();
});
