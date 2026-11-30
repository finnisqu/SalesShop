import {test,expect,type Page} from '@playwright/test';

test.use({timezoneId:'America/New_York'});
async function seed(page:Page){
 await page.addInitScript(()=>{
  if(sessionStorage.getItem('record-reliability-qc'))return;
  sessionStorage.setItem('record-reliability-qc','1');
  const timestamp='2026-10-01T12:00:00Z';
  const dates={createdAt:timestamp,updatedAt:timestamp};
  sessionStorage.setItem('salesshop-connections-tab-v1','deals');
  localStorage.setItem('salesshop-connections-layout-v1',JSON.stringify({deals:'board'}));
  localStorage.setItem('salesshop-react-crm-v1',JSON.stringify({schemaVersion:3,
   companies:[{id:'account-one',name:'Reliability Company',kind:'customer',...dates}],
   contacts:[],activities:[],projects:[
    {id:'yesterday',name:'Yesterday Deadline',stage:'Bid Development',dueDate:'2026-10-31',companyId:'account-one',...dates},
    {id:'today',name:'Today Deadline',stage:'Bid Development',dueDate:'2026-11-01',...dates},
    {id:'later',name:'Later Deadline',stage:'Bid Development',dueDate:'2026-11-04',...dates},
   ]}));
 });
}

test('legacy Board record links still open canonical Records pages',async({page})=>{
 await seed(page);
 await page.goto('/board/projects/yesterday');
 await expect(page.getByRole('heading',{name:'Yesterday Deadline',exact:true})).toBeVisible();
 await expect(page.locator('.connections-record-page')).toHaveAttribute('data-record-type','project');
 await page.goto('/board/accounts/account-one');
 await expect(page.getByRole('heading',{name:'Reliability Company',exact:true})).toBeVisible();
 await expect(page.locator('.connections-record-page')).toHaveAttribute('data-record-type','company');
});

test('Board distinguishes yesterday, today and later by local calendar day',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280');
 await page.clock.setFixedTime(new Date('2026-11-01T04:05:00Z')); // 12:05 AM EDT on DST transition day
 await seed(page);
 await page.goto('/connections');
 const card=(name:string)=>page.locator('.project-card').filter({has:page.getByRole('button',{name:'Preview deal '+name})});
 await expect(card('Yesterday Deadline').getByText('Past due',{exact:true})).toBeVisible();
 await expect(card('Today Deadline').getByText('Due soon',{exact:true})).toBeVisible();
 await expect(card('Today Deadline').getByText('Past due',{exact:true})).toHaveCount(0);
 await expect(card('Later Deadline').locator('.project-attention-flags')).toHaveCount(0);
});
