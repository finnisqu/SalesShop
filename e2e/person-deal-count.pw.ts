import {expect,test,type Page} from '@playwright/test';

async function seed(page:Page){
 await page.addInitScript(()=>{
  if(sessionStorage.getItem('deal-count-qc'))return;
  sessionStorage.setItem('deal-count-qc','1');
  const timestamp='2026-11-30T12:00:00Z';
  const dates={createdAt:timestamp,updatedAt:timestamp};
  const person=(id:string,name:string)=>({id,name,companyId:'company',...dates});
  const project=(id:string,name:string)=>({id,name,companyId:'company',stage:'Discovery',...dates});
  localStorage.setItem('salesshop-react-crm-v1',JSON.stringify({schemaVersion:3,
   companies:[{id:'company',name:'Count Test Company',kind:'customer',...dates}],
   contacts:[person('direct_person','Direct Person'),person('mixed_person','Mixed Person'),person('empty_person','Empty Person')],
   projects:[project('pecan','Pecan Jacks'),project('both','Both Links'),project('quote','Quote Only'),project('unrelated','Unrelated Deal'),project('clean','Clean Deal')],activities:[]}));
  localStorage.setItem('salesshop:deal-people:v1',JSON.stringify([
   {personId:'direct_person',dealId:'pecan',createdAt:timestamp},
   {personId:'mixed_person',dealId:'pecan',createdAt:timestamp},
   {personId:'mixed_person',dealId:'both',role:'Estimator',createdAt:timestamp},
   // Simulate a stale local membership for a contact no longer visible.
   {personId:'unavailable_person',dealId:'both',createdAt:timestamp},
   {personId:'unavailable_person',dealId:'unrelated',createdAt:timestamp},
  ]));
  const quote=(id:string,projectId:string,archivedAt?:string)=>({id,projectId,archivedAt,contactId:'mixed_person',companyId:'company',title:id,
   quoteNumber:'DRAFT-'+id,documentType:'quote',revision:0,status:'Draft',originalQuoteDate:'2026-11-30',quoteDate:'2026-11-30',
   sections:[],lines:[],customerColumns:{quantity:false,rate:false,lineAmount:true},customerNotes:'',internalNotes:'',history:[],...dates});
  localStorage.setItem('salesshop-react-quotes-v1',JSON.stringify({schemaVersion:2,activeQuoteId:'q1',quotes:[
   quote('q1','both'),quote('q2','both'),quote('q3','quote'),quote('q4','unrelated',timestamp),
  ]}));
 });
}
async function expectCount(page:Page,count:number){
 const center=page.getByRole('region',{name:'Linked records',exact:true});
 await expect(center.getByRole('tab',{name:/^Deals/}).locator('small')).toHaveText(String(count));
 const panel=center.getByRole('tabpanel',{name:'Deals',exact:true});
 await expect(panel.getByRole('group',{name:'Deals controls'}).locator('small')).toHaveText(count+' linked');
 await expect(panel.locator('.ss-deal-relations-row')).toHaveCount(count);
 return panel;
}

test('direct Deal without a Quote is counted in both headings',async({page})=>{
 await seed(page);
 await page.goto('/connections/people/direct_person');
 const panel=await expectCount(page,1);
 await expect(panel.getByRole('button',{name:/Pecan Jacks.*Direct contact/})).toBeVisible();
});

test('direct and Quote connections are deduplicated and stay in sync when changed',async({page})=>{
 await seed(page);
 await page.goto('/connections/people/mixed_person');
 const panel=await expectCount(page,3);
 await expect(panel.getByRole('button',{name:/Both Links.*Estimator.*2 linked quotes/})).toBeVisible();
 await expect(panel.getByRole('button',{name:/Quote Only.*Quote contact/})).toBeVisible();
 await expect(panel.getByRole('button',{name:/Unrelated Deal/})).toHaveCount(0);
 await page.getByRole('button',{name:'Manage links',exact:true}).click();
 page.once('dialog',dialog=>dialog.accept());
 await panel.getByRole('button',{name:'Unlink Deal Both Links'}).click();
 await expectCount(page,3);
 await expect(panel.getByRole('button',{name:/Both Links.*Quote contact.*2 linked quotes/})).toBeVisible();
 page.once('dialog',dialog=>dialog.accept());
 await panel.getByRole('button',{name:'Unlink Deal Pecan Jacks'}).click();
 await expectCount(page,2);
 await panel.getByRole('button',{name:'+ Add Deal',exact:true}).click();
 await panel.getByRole('group',{name:'Add Deal'}).getByRole('button',{name:/^Pecan Jacks/}).click();
 await expectCount(page,3);
 await page.reload();
 await expectCount(page,3);
});

test('no links displays zero, not all the company Deals',async({page})=>{
 await seed(page);
 await page.goto('/connections/people/empty_person');
 const panel=await expectCount(page,0);
 await expect(panel.getByText('No Deals linked yet.')).toBeVisible();
});

test('Deal counts only unique visible People and keeps actions protected by direct links',async({page})=>{
 await seed(page);
 await page.goto('/connections/deals/both');
 await expect(page.getByRole('heading',{name:'Both Links',exact:true})).toBeVisible();
 const center=page.getByRole('region',{name:'Linked records',exact:true});
 await expect(center.getByRole('tab',{name:/^People/}).locator('small')).toHaveText('1');
 const panel=center.getByRole('tabpanel',{name:'People'});
 await expect(panel.getByRole('group',{name:'People controls'}).locator('small')).toHaveText('1 linked');
 await expect(panel.locator('.ss-deal-relations-row')).toHaveCount(1);
 await expect(panel.getByRole('button',{name:/Mixed Person.*Estimator/})).toBeVisible();
 await expect(page.locator('.connections-record-header .ss-record-actions-menu')).toHaveCount(0);
 // An unavailable Person does not increase the displayed count, but its raw
 // membership still protects a Deal from being offered as safe to delete.
 await page.goto('/connections/deals/unrelated');
 await expect(page.getByRole('tab',{name:/^People/}).locator('small')).toHaveText('0');
 await expect(page.locator('.connections-record-header .ss-record-actions-menu')).toHaveCount(0);
 await page.goto('/connections/deals/clean');
 await expect(page.getByRole('tab',{name:/^People/}).locator('small')).toHaveText('0');
 await expect(page.locator('.connections-record-header .ss-record-actions-menu')).toBeVisible();
});
