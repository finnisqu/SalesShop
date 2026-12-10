import {expect,test,type Page} from '@playwright/test';

async function createDeal(page:Page,title:string){
 await page.goto('/connections');
 await page.getByRole('button',{name:/^\+ Deal/}).click({timeout:15000});
 const form=page.getByRole('dialog',{name:'Quick create deal'});
 await form.getByRole('textbox',{name:'Deal name'}).fill(title);
 await form.getByRole('button',{name:'Create deal',exact:true}).click();
 await expect(form).toBeHidden();
 await page.getByRole('button',{name:'Preview deal '+title,exact:true}).click();
 await page.getByRole('button',{name:/Go to page|Full page/}).click();
 await expect(page).toHaveURL(/\/connections\/deals\/project_/);
 await page.getByRole('tab',{name:'Project Actions',exact:true}).click();
 return page.url();
}

async function addMilestone(page:Page,title:string,dueDate:string,complete=false){
 const panel=page.getByRole('tabpanel',{name:'Project Actions',exact:true});
 await panel.getByRole('button',{name:'Add milestone',exact:true}).click();
 await panel.getByLabel('Milestone',{exact:true}).fill(title);
 if(dueDate)await panel.getByLabel('Due date').fill(dueDate);
 await panel.getByLabel('Notes').fill('Detail kept on the deal');
 await panel.getByRole('button',{name:'Save milestone'}).click();
 const checkbox=panel.getByRole('checkbox',{name:'Complete '+title});
 await expect(checkbox).toBeVisible();
 if(complete){await checkbox.click();await expect(checkbox).toBeHidden();}
}

test('Home groups open dates across deals without turning milestones into personal tasks',async({page})=>{
 await page.addInitScript(()=>sessionStorage.setItem('salesshop-connections-tab-v1','deals'));
 await page.clock.setFixedTime(new Date('2026-12-10T18:00:00Z'));
 const first=await createDeal(page,'Milestone QC A');
 await addMilestone(page,'Approve drawing','2026-12-09');
 await addMilestone(page,'Paid supplier','2026-12-08',true);
 await addMilestone(page,'Check cabinet layout','');
 const second=await createDeal(page,'Milestone QC B');
 await addMilestone(page,'Deliver slabs','2026-12-10');
 await addMilestone(page,'Long range delivery','2027-01-20');
 await page.goto('/home');
 const milestones=page.getByRole('region',{name:'Project milestones'});
 const overdue=milestones.getByRole('region',{name:/^Overdue/});
 const upcoming=milestones.getByRole('region',{name:/^Next 30 days/});
 const drawing=overdue.getByRole('button',{name:/Approve drawing Milestone QC A/});
 await expect(drawing).toBeVisible();
 await expect(upcoming.getByRole('button',{name:/Deliver slabs Milestone QC B Due today/})).toBeVisible();
 for(const excluded of ['Paid supplier','Check cabinet layout','Long range delivery','Detail kept on the deal'])
  await expect(milestones.getByText(excluded)).toHaveCount(0);
 await drawing.click();
 await expect(page).toHaveURL(first);
 await page.goBack();
 await expect(upcoming.getByRole('button',{name:/Deliver slabs/})).toBeVisible();
 await upcoming.getByRole('button',{name:/Deliver slabs/}).click();
 await expect(page).toHaveURL(second);
});
