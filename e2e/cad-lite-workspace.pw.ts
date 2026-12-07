import {expect,test,type Page} from '@playwright/test';

const cadUrl='https://cadlitedev.salesshop.work/';
const stagingOrigin='https://sales-staging.salesshop.work';
const targeted=(project:string)=>['phone-390','desktop-1280'].includes(project);

async function openCadTab(page:Page,mobile:boolean){
  if(mobile)await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
  await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'CAD Lite',exact:true}).click();
}

test('CAD Lite is a first-class destination even without iframe access',async({page},info)=>{
  test.skip(!targeted(info.project.name));
  const mobile=info.project.name==='phone-390';
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await page.goto('/home');
  const quoteId=await page.evaluate(async()=>{
    const quotePath='/src/store/quoteStore.ts',navigationPath='/src/store/navigationStore.ts';
    const {useQuoteStore}=await import(quotePath),{useNavigationStore}=await import(navigationPath);
    const id=useQuoteStore.getState().createQuote({title:'Draft kept beside CAD'});
    useNavigationStore.getState().openQuote(id);
    return id;
  });
  await expect(page).toHaveURL(new RegExp('/quotes/'+quoteId));
  await openCadTab(page,mobile);
  await expect(page).toHaveURL(/\/cad-lite$/);
  const main=page.getByRole('main',{name:'CAD Lite',exact:true});
  const launch=main.getByRole('link',{name:'Open CAD Lite in new tab'});
  await expect(launch).toHaveAttribute('href',cadUrl);
  await expect(launch).toHaveAttribute('target','_blank');
  await expect(launch).toHaveAttribute('rel','noopener noreferrer');
  await expect(main.locator('iframe')).toHaveCount(0);
  await expect(main.getByRole('button',{name:'Load CAD Lite here'})).toHaveCount(0);
  await page.reload();
  await expect(main).toBeVisible();
  if(mobile){
    await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
    await page.getByRole('button',{name:/Working quote Draft kept beside CAD/}).click();
  }else await page.getByRole('button',{name:'Return to working Quote draft Draft kept beside CAD'}).click();
  await expect(page).toHaveURL(new RegExp('/quotes/'+quoteId));
  await expect(page.getByRole('textbox',{name:'Quote title',exact:true})).toHaveValue('Draft kept beside CAD');
});

test('configured same-site host mounts a sandboxed CAD frame only on demand and preserves it across tabs',async({page},info)=>{
  test.skip(!targeted(info.project.name));
  test.skip(process.env.VITE_CAD_LITE_EMBED_ORIGIN!==stagingOrigin,'Enable the synthetic parent-origin test with VITE_CAD_LITE_EMBED_ORIGIN.');
  // All requests are local or fulfilled synthetically. No live CAD gateway is
  // contacted and no authentication/access test is implied by this fixture.
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin===stagingOrigin){
      const response=await route.fetch({url:'http://127.0.0.1:5173'+url.pathname+url.search});
      return route.fulfill({response});
    }
    if(url.href===cadUrl)return route.fulfill({contentType:'text/html',body:'<!doctype html><label>CAD draft name <input></label>',
      headers:{'content-security-policy':"frame-ancestors "+stagingOrigin}});
    return route.abort();
  });
  await page.goto(stagingOrigin+'/cad-lite');
  const main=page.getByRole('main',{name:'CAD Lite',exact:true});
  const frame=page.frameLocator('iframe[title="CAD Lite Dev"]');
  await expect(main.locator('iframe')).toHaveCount(0);
  await main.getByRole('button',{name:'Load CAD Lite here'}).click();
  await expect(main.locator('iframe')).toHaveAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');
  await expect(main.locator('iframe')).toHaveAttribute('referrerpolicy','no-referrer');
  await frame.getByRole('textbox',{name:'CAD draft name'}).fill('Live CAD frame state');
  const mobile=info.project.name==='phone-390';
  if(mobile)await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
  await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'Home',exact:true}).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator('iframe[title="CAD Lite Dev"]')).toBeHidden();
  await openCadTab(page,mobile);
  await expect(frame.getByRole('textbox',{name:'CAD draft name'})).toHaveValue('Live CAD frame state');
});
