import {expect,test,type Page} from '@playwright/test';

const toolsModule='**/src/components/ToolsWorkspace.tsx*';
const viewports=['desktop-1280','phone-390'];

async function prepare(page:Page,baseURL:string){
 const origin=new URL(baseURL).origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin
  ?route.continue():route.abort());
}

async function navigate(page:Page,name:'Home'|'Tools'){
 const menu=page.getByRole('button',{name:'Open SalesShop navigation'});
 if(await menu.isVisible())await menu.click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name,exact:true}).click();
}

test('Tools stays off Home startup and reloads the selected local Email view',async({page,baseURL},info)=>{
 test.skip(!viewports.includes(info.project.name));
 await prepare(page,baseURL!);
 let requests=0;
 let release!:()=>void;
 const blocked=new Promise<void>(resolve=>{release=resolve;});
 await page.route(toolsModule,async route=>{requests++;await blocked;await route.continue();});
 try{
  await page.goto('/home',{waitUntil:'domcontentloaded'});
  await expect(page.locator('.sales-app.view-home')).toBeVisible();
  expect(requests).toBe(0);
  await navigate(page,'Tools');
  await expect(page.getByRole('status').filter({hasText:'Opening Tools'})).toBeVisible();
  await expect.poll(()=>requests).toBe(1);
 }finally{release();}
 const tools=page.getByRole('main',{name:'SalesShop Tools'});
 await expect(tools.getByRole('region',{name:'Sales analytics overview'})).toBeVisible();
 const mobile=tools.locator('.ss-mobile-tab-picker summary');
 if(await mobile.isVisible()){
  await mobile.click();
  await tools.locator('.ss-mobile-tab-menu').getByRole('button',{name:'Email',exact:true}).click();
 }else{
  await tools.getByRole('navigation',{name:'Tools sections'}).getByRole('button',{name:'Email',exact:true}).click();
 }
 const email=tools.getByRole('region',{name:'Connected Email'});
 await expect(email.getByText('Sign in to SalesShop to use Gmail',{exact:true})).toBeVisible();
 await page.reload();
 await expect(email.getByText('Sign in to SalesShop to use Gmail',{exact:true})).toBeVisible();
});

test('Tools module failure does not close the SalesShop shell',async({page,baseURL},info)=>{
 test.skip(!viewports.includes(info.project.name));
 await prepare(page,baseURL!);
 await page.route(toolsModule,route=>route.abort('failed'));
 await page.goto('/tools');
 await expect(page.getByRole('alert').filter({hasText:'Tools couldn’t open'})).toBeVisible();
 await navigate(page,'Home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.unroute(toolsModule);
 await page.goto('/tools');
 await expect(page.getByRole('main',{name:'SalesShop Tools'})).toBeVisible();
});
