import {test,expect,type Page} from '@playwright/test';

// A missing or zero-sized Board is a release blocker, even when build and
// navigation pass. These checks use only Vite's disposable local QC store.
async function selectRecordsSection(page:Page,label:'Deals'|'Companies') {
 const mobile=page.locator('.ss-mobile-tab-picker:visible');
 if(await mobile.isVisible()){
  await mobile.locator('summary').click();
  await mobile.getByRole('button',{name:label,exact:true}).click();
 }else await page.locator('.records-section-nav-tabs').getByRole('button',{name:label,exact:true}).click();
}
async function showBoard(page:Page,label:'Deals'|'Companies') {
 await selectRecordsSection(page,label);
 const mobileSwitch=page.getByRole('button',{name:`Switch ${label} to Board view`});
 if(await mobileSwitch.isVisible())await mobileSwitch.click();
 else if(!await page.locator('.board-view').isVisible())
  await page.getByRole('button',{name:'Board layout'}).click();
 await expect(page.locator('.board-view')).toBeVisible();
 await expect(page.locator('.project-board')).toBeVisible();
}
async function board(page:Page) {
 await page.goto('/connections');
 await expect(page.locator('.sales-app.view-dashboard')).toBeVisible();
 await showBoard(page,'Deals');
}

async function hasUsableBoardViewport(page:Page,label:string) {
 const dimensions=await page.locator('.board-view').evaluate(element=>{
  const view=element.getBoundingClientRect();
  const stage=element.querySelector('.project-board')?.getBoundingClientRect();
  const column=element.querySelector('.board-column')?.getBoundingClientRect();
  const stack=element.querySelector('.board-card-stack')?.getBoundingClientRect();
  return {
   viewHeight:view.height,stageHeight:stage?.height??0,
   columnHeight:column?.height??0,stackHeight:stack?.height??0,
   viewWidth:view.width,
  };
 });
 expect(dimensions.viewWidth,label+' view width').toBeGreaterThan(300);
 expect(dimensions.viewHeight,label+' view must not collapse').toBeGreaterThan(210);
 expect(dimensions.stageHeight,label+' stage rail must be visible').toBeGreaterThan(120);
 expect(dimensions.columnHeight,label+' stage background must be visible').toBeGreaterThan(120);
 expect(dimensions.stackHeight,label+' card list must be visible').toBeGreaterThan(30);
}

test('Records Deals and Companies render usable boards and remember each layout',async({page})=>{
 await board(page);
 await hasUsableBoardViewport(page,'Deals');
 await showBoard(page,'Companies');
 await expect(page.locator('.accounts-view')).toBeVisible();
 await hasUsableBoardViewport(page,'Companies');
 // Do not reselect Board layout here: the retained preference itself is
 // what the test must prove.
 await selectRecordsSection(page,'Deals');
 await expect(page.locator('.accounts-view')).toHaveCount(0);
 await expect(page.locator('.board-view')).toBeVisible();
 await hasUsableBoardViewport(page,'Deals after switch');
 await selectRecordsSection(page,'Companies');
 await expect(page.locator('.accounts-view')).toBeVisible();
 await hasUsableBoardViewport(page,'Companies after switch');
});

test('Records Board name-only creation stays on the Board and persists',async({page})=>{
 await board(page);
 const add=page.getByRole('button',{name:/^\+ Deal/});
 await add.click();
 const dialog=page.getByRole('dialog',{name:'Quick create deal'});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('textbox',{name:'Deal name'})).toBeVisible();
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await expect(dialog).not.toBeVisible();
 await expect(page.locator('.board-view')).toBeVisible();
 const before=page.url();
 await add.click();
 await dialog.getByRole('textbox',{name:'Deal name'}).fill('Synthetic Board persistence 531');
 await dialog.getByRole('button',{name:'Create deal',exact:true}).click();
 await expect(dialog).not.toBeVisible();
 await expect(page).toHaveURL(before);
 await expect(page.locator('.board-view').getByText('Synthetic Board persistence 531',{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.locator('.board-view').getByText('Synthetic Board persistence 531',{exact:true})).toBeVisible();
});
