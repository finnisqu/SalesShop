import {expect,test} from '@playwright/test';

test('CAD tab previews exact revised measurements and rejects unsafe replacements without writing',async({page},info)=>{
  test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
  const mobile=info.project.name==='phone-390';
  await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  await page.goto('/home');
  if(mobile)await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
  await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'CAD Lite',exact:true}).click();
  await expect(page).toHaveURL(/\/cad-lite$/);
  const preview=page.getByRole('region',{name:'Drawing revision preview'});
  const scenario=preview.getByLabel('Sample scenario');
  const status=preview.getByRole('status');
  const comparison=preview.getByRole('list',{name:'Takeoff comparison'});
  await expect(preview).toBeVisible();
  const localBefore=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()));
  await expect(status).toHaveText('Added: 1 · Changed: 1 · Removed: 1 · Unchanged: 1');
  await expect(comparison.locator(':scope > li')).toHaveCount(4);
  const island=comparison.getByRole('heading',{name:'Island top Changed'});
  await expect(island).toHaveCount(1);
  await expect(comparison.getByText('Island · 81.997 × 25.5 in · Qty 2')).toBeVisible();
  await expect(comparison.getByText('Island · 81.998 × 25.5 in · Qty 2')).toBeVisible();
  await expect(comparison.getByText('Cut seam at 31.247 in along length')).toHaveCount(2);
  await expect(comparison.getByRole('heading',{name:'Breakfast ledge Removed'})).toBeVisible();
  await expect(comparison.getByRole('heading',{name:'Bath vanity Added'})).toBeVisible();
  await expect(comparison.getByRole('heading',{name:'Perimeter top Unchanged'})).toBeVisible();
  await expect(preview.getByRole('button',{name:/apply|save|update/i})).toHaveCount(0);

  for(const [value,message] of [
    ['resend','Already on this revision. No changes.'],
    ['issued','Issued quotes cannot be changed. Compare against a draft instead.'],
    ['copy','This is a different saved drawing. It cannot replace takeoffs from the original.'],
    ['unsupported','This revision contains geometry that cannot be compared safely. No missing pieces were inferred.'],
    ['older','This revision is older than the one already on the draft.'],
  ]){
    await scenario.selectOption(value);
    await expect(status).toHaveText(message);
    await expect(comparison).toHaveCount(0);
  }
  await scenario.selectOption('revised');
  await expect(comparison.locator(':scope > li')).toHaveCount(4);
  if(mobile)expect(await preview.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
  expect(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort()))).toBe(localBefore);
});
