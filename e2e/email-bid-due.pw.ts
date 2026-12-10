import {expect,test,type Page} from '@playwright/test';

const org='bid-qc-org',user='bid-qc-user',mailbox='bid-owner@example.test';
const scope='org:'+org+':user:'+user;
const project='Synthetic Manufacturing Center';
const preview='ITB: '+project;
const fixture=[
 {id:'thread-kern',subject:preview,from:'Bid feed <bidfeed@example.test>',
  snippet:'GC: Kern Synthetic | Bid due Dec 16, 2026 at 10 AM ET',
  date:'2026-12-10T13:00:00.000Z',participants:[],messageCount:1,latestMessageId:'message-kern'},
 {id:'thread-cooper',subject:preview,from:'Bid feed <bidfeed@example.test>',
  snippet:'GC: Cooper Synthetic | Bid due Dec 16, 2026 at 3 PM ET',
  date:'2026-12-10T13:00:00.000Z',participants:[],messageCount:1,latestMessageId:'message-cooper'},
];
async function counts(page:Page){
 return page.evaluate(async name=>{
  const c=await import(String('/src/store/crmStore.ts'));
  const t=await import(String('/src/store/personalTaskStore.ts'));
  const deals=c.useCrmStore.getState().projects.filter((deal:{name:string})=>deal.name===name);
  const tasks=t.usePersonalTaskStore.getState().tasks.filter((task:{title:string})=>task.title.includes(name));
  return {deals:deals.length,taskDates:tasks.map((task:{dueDate?:string})=>task.dueDate)};
 },project);
}

test('Bid Due keeps GC deadlines separate and prefill is read-only until confirmation',async ({page})=>{
 await page.route('**/*',route=>{
  const host=new URL(route.request().url()).hostname;
  return host==='127.0.0.1'||host==='localhost'?route.continue():route.abort();
 });
 await page.addInitScript(()=>sessionStorage.setItem('salesshop-tools-section-v1','email'));
 await page.goto('/tools');
 await expect(page.getByRole('region',{name:'Connected Email'})).toBeVisible();
 await page.evaluate(async ({org,user,mailbox,scope,fixture})=>{
  const a=await import(String('/src/store/authStore.ts'));
  const g=await import(String('/src/store/gmailSession359a.ts'));
  const l=await import(String('/src/store/emailThreadLinkStore359a.ts'));
  const t=await import(String('/src/store/personalTaskStore.ts'));
  a.useAuthStore.setState({mode:'cloud',ready:true,organizationId:org,user:{id:user,email:mailbox},teamRole:'owner'});
  for(let index=0;index<60&&g.useGmailSessionStore.getState().scope!==scope;index++)
   await new Promise(requestAnimationFrame);
  l.useEmailThreadLinkStore.setState({scope,links:[]});
  g.useGmailSessionStore.setState({scope,mailbox,token:'test-token',persistent:true,
   expiresAt:Date.now()+3_600_000,status:'connected',error:null,loading:false,
   query:'newer_than:90d',threads:fixture});
  t.usePersonalTaskStore.getState().load(scope);
  t.usePersonalTaskStore.getState().setSyncStatus('saved');
 },{org,user,mailbox,scope,fixture});
 const queueToggle=page.locator('.ss-email-bid-due > summary');
 await queueToggle.click();
 const queue=page.getByRole('region',{name:'Bid Due review'});
 const kern=queue.locator('article').filter({hasText:'GC: Kern Synthetic'});
 const cooper=queue.locator('article').filter({hasText:'GC: Cooper Synthetic'});
 await expect(queue.getByRole('heading',{name:project,exact:true})).toHaveCount(1);
 await expect(kern.getByText(/10 AM ET/)).toBeVisible();
 await expect(cooper.getByText(/3 PM ET/)).toBeVisible();
 await expect.poll(()=>counts(page)).toEqual({deals:0,taskDates:[]});

 await kern.getByRole('button',{name:'Review Deal'}).click();
 const dealReview=queue.getByRole('form',{name:'Review new Deal'});
 await expect(dealReview.getByLabel('Deal name')).toHaveValue(project);
 await expect.poll(()=>counts(page)).toEqual({deals:0,taskDates:[]});
 await dealReview.getByRole('button',{name:'Cancel'}).click();
 await expect.poll(()=>counts(page)).toEqual({deals:0,taskDates:[]});
 await kern.getByRole('button',{name:'Review Deal'}).click();
 await dealReview.getByRole('button',{name:'Create Deal',exact:true}).click();
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:[]});

 await cooper.getByRole('button',{name:'Review Task'}).click();
 const taskReview=queue.getByRole('form',{name:'Review private bid Task'});
 await expect(taskReview.getByLabel('Confirm cutoff date')).toHaveValue('2026-12-16');
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:[]});

 // A mailbox result changed after review opened. The old draft cannot write.
 await page.evaluate(async()=>{
  const g=await import(String('/src/store/gmailSession359a.ts'));
  const state=g.useGmailSessionStore.getState();
  g.useGmailSessionStore.setState({threads:state.threads.map((thread:{id:string;snippet:string})=>
   thread.id==='thread-cooper'?{...thread,snippet:thread.snippet+' Updated.'}:thread)});
 });
 await taskReview.getByRole('button',{name:'Create private Task',exact:true}).click();
 await expect(taskReview.getByRole('alert')).toHaveText(/workspace, email or permissions changed/);
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:[]});
 await taskReview.getByRole('button',{name:'Cancel'}).click();
 await cooper.getByRole('button',{name:'Review Task'}).click();
 await taskReview.getByRole('button',{name:'Create private Task',exact:true}).click();
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:['2026-12-16']});
 await cooper.getByRole('button',{name:'Review Task'}).click();
 await taskReview.getByRole('button',{name:'Create private Task',exact:true}).click();
 await expect(taskReview.getByRole('alert')).toHaveText(/already exists/);
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:['2026-12-16']});
 await taskReview.getByRole('button',{name:'Cancel'}).click();
 await kern.getByRole('button',{name:'Review Task'}).click();
 await taskReview.getByRole('button',{name:'Create private Task',exact:true}).click();
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:['2026-12-16','2026-12-16']});
 await kern.getByRole('button',{name:'Open email'}).click();
 await expect(queue).toBeHidden();
 const back=page.getByRole('button',{name:/Back to mail/});
 if(await back.isVisible())await back.click();
 await queueToggle.click();
 await kern.getByRole('button',{name:'Review Task'}).click();
 await expect(taskReview).toBeVisible();
 await page.evaluate(async()=>{
  const a=await import(String('/src/store/authStore.ts'));
  a.useAuthStore.setState({teamRole:'viewer'});
 });
 // The application's viewer shell hides the Email workspace entirely.
 await expect(taskReview.getByRole('button',{name:'Create private Task',exact:true})).toBeHidden();
 await expect.poll(()=>counts(page)).toEqual({deals:1,taskDates:['2026-12-16','2026-12-16']});
});
