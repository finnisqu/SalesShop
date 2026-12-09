import {expect,test,type Page} from '@playwright/test';

const mainCadUrl='https://cad.salesshop.work/';
const stagingOrigin=process.env.VITE_CAD_LITE_EMBED_ORIGIN==='https://app.salesshop.work'
  ?'https://app.salesshop.work':'https://sales-staging.salesshop.work';
const prod=stagingOrigin==='https://app.salesshop.work';
const cadUrl=prod?mainCadUrl:'https://cadlitedev.salesshop.work/';
const frameTitle=prod?'CAD Lite':'CAD Lite Dev';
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
  const controls=page.getByRole('group',{name:'CAD Lite controls'});
  const header=page.locator(mobile?'.mobile-app-commandbar':'.app-header');
  await expect(header.getByRole('group',{name:'CAD Lite controls'})).toBeVisible();
  const launch=controls.getByRole('link',{name:'Open CAD Lite in new tab'});
  await expect(launch).toHaveAttribute('href',mainCadUrl);
  await expect(launch).toHaveAttribute('target','_blank');
  await expect(launch).toHaveAttribute('rel','noopener noreferrer');
  await expect(main.locator('iframe')).toHaveCount(0);
  await expect(controls.getByRole('button',{name:'Load CAD Lite here'})).toHaveCount(0);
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
  const mobile=info.project.name==='phone-390';
  await page.goto(stagingOrigin+'/home');
  await openCadTab(page,mobile);
  await expect(page).toHaveURL(stagingOrigin+'/cad-lite');
  const main=page.getByRole('main',{name:'CAD Lite',exact:true});
  const frame=page.frameLocator(`iframe[title="${frameTitle}"]`);
  await expect(main.locator('iframe')).toHaveCount(0);
  const header=page.locator(mobile?'.mobile-app-commandbar':'.app-header');
  const controls=header.getByRole('group',{name:frameTitle+' controls'});
  const load=controls.getByRole('button',{name:'Load CAD Lite here'});
  if(mobile)await page.setViewportSize({width:320,height:700});
  await expect(load).toBeInViewport();
  await expect(controls.getByRole('link',{name:'Open CAD Lite in new tab'})).toHaveAttribute('href',cadUrl);
  if(prod)await expect(main.getByRole('link',{name:'Open DEV to export an older drawing'})).toBeVisible();
  await load.click();
  const [barBounds,frameBounds]=await Promise.all([header.boundingBox(),main.locator('iframe').boundingBox()]);
  expect(barBounds).not.toBeNull();
  expect(frameBounds).not.toBeNull();
  expect(frameBounds!.y-(barBounds!.y+barBounds!.height)).toBeLessThanOrEqual(2);
  await expect(main.locator('iframe')).toHaveAttribute('sandbox','allow-scripts allow-same-origin allow-downloads');
  await expect(main.locator('iframe')).toHaveAttribute('referrerpolicy','no-referrer');
  await frame.getByRole('textbox',{name:'CAD draft name'}).fill('Live CAD frame state');
  const reload=controls.getByRole('button',{name:'Reload CAD Lite here'});
  page.once('dialog',async dialog=>{
    expect(dialog.message()).toContain('unsaved drawing changes');
    await dialog.dismiss();
  });
  await reload.click();
  await expect(frame.getByRole('textbox',{name:'CAD draft name'})).toHaveValue('Live CAD frame state');
  if(mobile)await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
  await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'Home',exact:true}).click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.locator(`iframe[title="${frameTitle}"]`)).toBeHidden();
  await expect(controls).toHaveCount(0);
  await openCadTab(page,mobile);
  await expect(frame.getByRole('textbox',{name:'CAD draft name'})).toHaveValue('Live CAD frame state');
  page.once('dialog',dialog=>dialog.accept());
  await reload.click();
  await expect(frame.getByRole('textbox',{name:'CAD draft name'})).toHaveValue('');
});
