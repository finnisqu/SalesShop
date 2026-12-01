import {expect,test,type Page} from '@playwright/test';
import {RELATIONSHIP_MARKERS,OUR_COMPANY_MARKER} from '../src/services/companyRelationship';

/** Synthetic records only. Exercise the real Activity History filters and
 * return to the directory after switching tabs, without a cloud session. */
async function seed(page:Page){
 await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:5173'
  ?route.continue():route.abort());
 const stamp='2026-11-30T12:00:00Z';
 const companies=[
  {id:'prospect',name:'QC Prospect',kind:'customer',aliases:[RELATIONSHIP_MARKERS.prospect]},
  {id:'customer',name:'QC Customer',kind:'customer',aliases:[RELATIONSHIP_MARKERS.customer]},
  {id:'internal',name:'QC Internal',kind:'non-customer',aliases:[OUR_COMPANY_MARKER]},
 ].map(item=>({...item,createdAt:stamp,updatedAt:stamp}));
 const contacts=[
  {id:'pat',name:'Prospect Pat',companyId:'prospect'},
  {id:'cam',name:'Customer Cam',companyId:'customer'},
  {id:'sam',name:'Internal Sam',companyId:'internal'},
 ].map(item=>({...item,createdAt:stamp,updatedAt:stamp}));
 const projects=[{id:'deal',name:'QC Deal',stage:'Discovery',companyId:'customer',createdAt:stamp,updatedAt:stamp}];
 const activities=[
  {id:'call',type:'manual-touchpoint',summary:'Prospect call QC',contactId:'pat',metadata:{interactionMethod:'call'}},
  {id:'email',type:'manual-touchpoint',summary:'Customer email QC',contactId:'cam',metadata:{interactionMethod:'email'}},
  {id:'stage',type:'project-stage-changed',summary:'Customer stage QC',projectId:'deal'},
  {id:'internal',type:'manual-touchpoint',summary:'Internal call QC',contactId:'sam',metadata:{interactionMethod:'call'}},
  {id:'missing',type:'manual-touchpoint',summary:'Unlinked call QC',metadata:{interactionMethod:'call'}},
 ].map(item=>({...item,occurredAt:stamp}));
 await page.addInitScript(doc=>{
  if(sessionStorage.getItem('activity-qc-seeded'))return;
  sessionStorage.setItem('activity-qc-seeded','1');
  sessionStorage.setItem('salesshop-connections-tab-v1','activity');
  localStorage.setItem('salesshop-react-crm-v1',JSON.stringify(doc));
 },{schemaVersion:3,companies,contacts,projects,activities});
}

test('Activity history filters preserve relationship results across tab navigation',async({page},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name),'Representative desktop and phone');
 await seed(page);
 await page.goto('/connections');
 const history=page.getByRole('region',{name:'Activity history'});
 const names=history.locator('.connections-table-open');
 await expect(names).toHaveCount(5);
 const filters=history.locator('.ss-worktable-filter-menu');
 await filters.locator('summary').click();
 const relationship=filters.getByRole('combobox',{name:'Relationship'});
 const method=filters.getByRole('combobox',{name:'Method'});
 await relationship.selectOption('customer');
 await expect(names).toHaveCount(2);
 await expect(names.filter({hasText:'Customer email QC'})).toHaveCount(1);
 await expect(names.filter({hasText:'Customer stage QC'})).toHaveCount(1);
 await method.selectOption('email');
 await expect(names).toHaveText(['Customer email QC']);
 await method.selectOption('all');
 await relationship.selectOption('internal');
 await expect(names).toHaveText(['Internal call QC']);
 await relationship.selectOption('unlinked');
 await expect(names).toHaveText(['Unlinked call QC']);
 await filters.getByRole('button',{name:'Clear filters'}).click();
 await expect(names).toHaveCount(5);
 if(info.project.name==='phone-390')await filters.getByRole('button',{name:'Done · View results'}).click();
 else await filters.locator('summary').click();
 const mobile=info.project.name==='phone-390';
 if(mobile){
  await page.getByLabel('Records sections, selected Activity',{exact:true}).click({timeout:10000});
  await page.locator('.ss-mobile-tab-menu').getByRole('button',{name:'People',exact:true}).click({timeout:10000});
 }else{
  await page.getByRole('navigation',{name:'Records sections'}).getByRole('button',{name:/^People/}).click({timeout:10000});
 }
 await expect(page.getByRole('region',{name:'People directory'})).toBeVisible();
 await expect(page.getByRole('region',{name:'People directory'})).toContainText('Prospect Pat');
 if(mobile){
  await page.getByLabel('Records sections, selected People',{exact:true}).click({timeout:10000});
  await page.locator('.ss-mobile-tab-menu').getByRole('button',{name:'Activity',exact:true}).click({timeout:10000});
 }else{
  await page.getByLabel('Records sections menu',{exact:true}).click({timeout:10000});
  await page.getByRole('group',{name:'Records sections options'}).getByRole('button',{name:'Activity',exact:true}).click({timeout:10000});
 }
 await expect(names).toHaveCount(5);
 await page.getByRole('button',{name:'Search Records',exact:true}).click({timeout:10000});
 await page.getByPlaceholder('Search activities…').fill('prospect',{timeout:10000});
 await expect(names).toHaveText(['Prospect call QC']);
});
