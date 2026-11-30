import {expect,test,type Page} from '@playwright/test';

/** Synthetic local-only data: the old record was updated most recently, but
 * the new record must be first in every primary CRM directory. */
const old='2025-01-01T10:00:00Z',recent='2025-01-02T11:00:00Z',updated='2025-02-01T10:00:00Z';
async function seed(page:Page,tab='people'){
 await page.addInitScript(({old,recent,updated,tab})=>{
  if(sessionStorage.getItem('record-header-qc'))return;
  sessionStorage.setItem('record-header-qc','1');
  sessionStorage.setItem('salesshop-connections-tab-v1',tab);
  localStorage.setItem('salesshop-connections-layout-v1',JSON.stringify({companies:'table',deals:'table'}));
  localStorage.setItem('salesshop-react-crm-v1',JSON.stringify({schemaVersion:3,
   companies:[
    {id:'company_old',name:'Alpha Construction',kind:'customer',createdAt:old,updatedAt:updated},
    {id:'company_recent',name:'Zulu Construction',kind:'customer',createdAt:recent,updatedAt:recent}],
   contacts:[
    {id:'contact_old',name:'Alpha Contact',createdAt:old,updatedAt:updated},
    {id:'contact_recent',name:'Zulu Contact',companyId:'company_recent',title:'Estimator',
     email:'qc@example.com',phone:'5551231234',createdAt:recent,updatedAt:recent}],
   projects:[
    {id:'project_old',name:'Alpha Deal',stage:'Discovery',createdAt:old,updatedAt:updated},
    {id:'project_recent',name:'Zulu Deal',stage:'Discovery',companyId:'company_recent',
     createdAt:recent,updatedAt:recent}],activities:[]}));
  for(const key of ['companies','people','deals']){
   localStorage.setItem('salesshop-connections-grid-v1:'+key+':sort',JSON.stringify({key:'name',reverse:false}));
  }
 },{old,recent,updated,tab});
}
test('Person company and contact actions share a compact, responsive header',async({page},info)=>{
 test.skip(!['phone-320','phone-390','desktop-1280'].includes(info.project.name));
 await seed(page);
 await page.goto('/connections/people/contact_recent');
 const header=page.locator('.connections-record-header');
 const title=header.getByRole('heading',{name:'Zulu Contact',exact:true});
 await expect(title).toBeVisible();
 await expect(header.locator('.connections-record-company')).toHaveText('Zulu Construction');
 await expect(header.locator('.connections-record-type')).toHaveCount(0);
 const shortcuts=header.locator('.ss-record-header-shortcuts');
 await expect(shortcuts.getByRole('link')).toHaveCount(3);
 await expect(shortcuts.getByRole('button')).toHaveCount(0);
 const actions=header.locator('.connections-record-actions');
 const log=actions.getByRole('button',{name:'Log Activity with Zulu Contact'});
 await expect(log).toHaveText('Log Activity');
 const geometry=await header.evaluate(el=>{
  const box=(selector:string)=>el.querySelector(selector)!.getBoundingClientRect();
  const head=box('h1'),company=box('.connections-record-company');
  const icons=box('.ss-record-header-shortcuts'),actions=box('.connections-record-actions');
  const menu=box('.ss-record-actions-menu>summary'),log=box('.sales-log-launcher'),create=box('.ss-record-new-launcher');
  const center=(r:DOMRect)=>r.top+r.height/2;
  return {companyAbove:company.bottom<=head.top,iconsAfter:icons.left>=head.right,
   iconDelta:Math.abs(center(head)-center(icons)),actionDelta:Math.abs(center(head)-center(actions)),
   buttonsInOrder:menu.left<log.left&&log.left<create.left,
   buttonDelta:Math.max(Math.abs(center(menu)-center(log)),Math.abs(center(log)-center(create))),
   overflow:document.documentElement.scrollWidth-innerWidth};
 });
 expect(geometry.companyAbove).toBe(true);
 expect(geometry.buttonsInOrder).toBe(true);
 expect(geometry.buttonDelta).toBeLessThanOrEqual(2);
 expect(geometry.overflow).toBeLessThanOrEqual(4);
 if(info.project.name.startsWith('desktop')){
  expect(geometry.iconsAfter).toBe(true);
  expect(geometry.iconDelta).toBeLessThanOrEqual(2);
  expect(geometry.actionDelta).toBeLessThanOrEqual(2);
 }
 await log.click();
 const dialog=page.getByRole('dialog',{name:'Log Activity'});
 await expect(dialog).toBeVisible();
 await expect(dialog).toContainText('Zulu Contact');
 await dialog.getByRole('button',{name:'Close Log Activity'}).click();
 await expect(dialog).toHaveCount(0);
 await expect(title).toBeVisible();
});
for(const [tab,first,second] of [
 ['companies','Zulu Construction','Alpha Construction'],
 ['people','Zulu Contact','Alpha Contact'],
 ['deals','Zulu Deal','Alpha Deal'],
] as const){
 test(tab+' defaults to newest created and remembers an explicit alphabetical choice',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280');
  await seed(page,tab);
  await page.goto('/connections');
  const table=page.locator('.connections-table-scroll');
  const names=table.locator('.connections-table-open');
  await expect(names).toHaveText([first,second]);
  await expect(table.getByRole('columnheader',{name:'Sort by Created',exact:true})).toHaveAttribute('aria-sort','descending');
  await table.getByRole('button',{name:'Sort by '+(tab==='companies'?'Company name':tab==='deals'?'Deal name':'Name'),exact:true}).click({timeout:10000});
  await expect(names).toHaveText([second,first]);
  await page.reload();
  await expect(names).toHaveText([second,first]);
 });
}
