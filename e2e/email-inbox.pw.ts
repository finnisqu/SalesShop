import {expect,test,type Page} from '@playwright/test';

const mailbox='owner@example.test';
const subject='Jamestown cabinet schedule';
const snippet='Cabinet drawings are ready for review.';
const body='Synthetic email body. Millwork delivery is Friday.';
const from='"Morgan Cabinetry" <morgan@example.test>';

async function openEmail(page:Page) {
 await page.addInitScript(()=>sessionStorage.setItem('salesshop-tools-section-v1','email'));
 await page.goto('/tools');
 await expect(page.getByRole('region',{name:'Connected Email'})).toBeVisible();
}
async function connectFixture(page:Page) {
 // Inject a disposable in-memory Gmail session only after the local Tools route
 // mounts. All Gmail requests are intercepted; no actual sign-in or mail is used.
 await page.evaluate(async (mailbox)=>{
  const auth=await import(String('/src/store/authStore.ts'));
  const gmail=await import(String('/src/store/gmailSession359a.ts'));
  const links=await import(String('/src/store/emailThreadLinkStore359a.ts'));
  const org='inbox-qc-org',user='inbox-qc-user',scope='org:'+org+':user:'+user;
  auth.useAuthStore.setState({mode:'cloud',ready:true,organizationId:org,user:{id:user,email:mailbox},teamRole:'owner'});
  for(let i=0;i<60&&gmail.useGmailSessionStore.getState().scope!==scope;i++)
   await new Promise(requestAnimationFrame);
  links.useEmailThreadLinkStore.setState({scope,links:[]});
  gmail.useGmailSessionStore.setState({
   scope,mailbox,token:'synthetic-token',expiresAt:Date.now()+3_600_000,
   persistent:true,status:'connected',error:null,loading:false,
   query:'newer_than:90d',nextPageToken:'page-2',
   threads:[],
  });
  await gmail.useGmailSessionStore.getState().search('newer_than:90d');
 },mailbox);
}
test('Email is a compact inbox with on-demand help and preserved CRM actions',async ({page},testInfo)=>{
 const queries:string[]=[];
 const sizes:string[]=[];
 const requests:string[]=[];
 await page.route('**/*',route=>{
  const host=new URL(route.request().url()).hostname;
  return host==='127.0.0.1'||host==='localhost'?route.continue():route.abort();
 });
 await page.route('https://gmail.googleapis.com/**',async route=>{
  const url=new URL(route.request().url());
  requests.push(route.request().method());
  if(url.pathname.endsWith('/threads')){
   queries.push(url.searchParams.get('q')??'');
   sizes.push(url.searchParams.get('maxResults')??'');
   await route.fulfill({json:{threads:url.searchParams.has('pageToken')?[{id:'thread-1'},{id:'page2-51'}]:
    [{id:'thread-1'},...Array.from({length:49},(_,i)=>({id:'thread-extra-'+(i+1)}))],...(
    url.searchParams.has('pageToken')?{}:{nextPageToken:'page-2'})}});
   return;
  }
  const id=url.pathname.split('/').at(-1);
  const index=id==='thread-1'?0:Number(id?.split('-').at(-1))||1;
  const topics=['Building 5 delivery window','Stone sample confirmation','Shop drawing revisions',
   'Supplier lead time','December bid invite','Countertop punch list','Phase 1 installer availability'];
  await route.fulfill({json:{id,messages:[{
   id:'msg-'+id,internalDate:String(Date.now()-index*86_400_000),snippet,
   payload:{mimeType:'text/plain',headers:[
    {name:'Subject',value:index===0?subject:topics[(index-1)%topics.length]},
    {name:'From',value:index===0?from:`Project team ${index} <team-${index}@example.test>`},
    {name:'To',value:mailbox},
   ],body:{data:Buffer.from(body).toString('base64url')}},
  }]}});
 });
 await openEmail(page);
 const workspace=page.getByRole('region',{name:'Connected Email'});
 const help=workspace.getByText('Help & diagnostics',{exact:true});
 await expect(workspace.getByRole('button',{name:'Check this browser'})).toBeHidden();
 await help.click();
 await workspace.getByText('Connection checks',{exact:true}).click();
 await expect(workspace.getByRole('button',{name:'Check this browser'})).toBeVisible();
 await expect(workspace.getByText('Saved connections use encrypted',{exact:false})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(workspace.getByRole('button',{name:'Check this browser'})).toBeHidden();
 expect(requests).toEqual([]);
 await connectFixture(page);
 const row=workspace.getByRole('button',{name:/Morgan Cabinetry.*Jamestown cabinet schedule/});
 await expect(row).toBeVisible();
 const rows=workspace.locator('.ss-email-thread-row');
 await expect(rows).toHaveCount(50);
 await expect(workspace.getByRole('textbox',{name:'Gmail search'})).toHaveValue('');
 await expect(workspace.getByRole('button',{name:'Disconnect'})).toBeHidden();
 await workspace.getByText(mailbox,{exact:true}).first().click();
 await expect(workspace.getByText(/read-only · Auto-renewing/)).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(workspace.getByRole('button',{name:'Disconnect'})).toBeHidden();

 await workspace.getByRole('button',{name:'Inbox',exact:true}).click();
 await expect.poll(()=>queries.at(-1)).toBe('in:inbox newer_than:90d');
 await expect(workspace.getByRole('heading',{name:/^Inbox/})).toBeVisible();
 await workspace.getByRole('textbox',{name:'Gmail search'}).fill('draft text not yet submitted');
 await workspace.getByRole('button',{name:'Load more conversations'}).click();
 await expect.poll(()=>queries.length).toBe(3);
 expect(queries[2]).toBe('in:inbox newer_than:90d');
 await expect(rows).toHaveCount(51);
 await expect(row).toHaveCount(1);
 await workspace.getByRole('button',{name:'Refresh mail',exact:true}).click();
 await expect.poll(()=>queries.length).toBe(4);
 expect(queries[3]).toBe('in:inbox newer_than:90d');
 await expect(rows).toHaveCount(50);
 await expect(workspace.getByRole('textbox',{name:'Gmail search'})).toHaveValue('draft text not yet submitted');
 await workspace.getByRole('button',{name:'Unread',exact:true}).click();
 await expect.poll(()=>queries.at(-1)).toBe('is:unread newer_than:90d');
 await expect(workspace.getByRole('heading',{name:'Unread',exact:true})).toBeVisible();
 await workspace.getByRole('button',{name:'Sent',exact:true}).click();
 await expect.poll(()=>queries.at(-1)).toBe('in:sent newer_than:90d');
 await workspace.getByRole('textbox',{name:'Gmail search'}).fill('subject:Jamestown');
 await workspace.getByRole('button',{name:'Search',exact:true}).click();
 await expect.poll(()=>queries.at(-1)).toBe('subject:Jamestown');
 await expect(workspace.getByRole('heading',{name:/^Search results/})).toBeVisible();
 await expect(row).toBeVisible();
 await page.screenshot({path:testInfo.outputPath('inbox.png')});
 await row.click();
 const reader=workspace.getByRole('region',{name:'Selected conversation'});
 await expect(reader.getByText(body)).toBeVisible();
 const previous=reader.getByRole('button',{name:'Previous conversation',exact:true});
 const next=reader.getByRole('button',{name:'Next conversation',exact:true});
 await expect(previous).toBeDisabled();
 await next.click();
 await expect(reader.getByRole('heading',{name:'Building 5 delivery window',exact:true})).toBeVisible();
 await previous.click();
 await expect(reader.getByRole('heading',{name:subject,exact:true})).toBeVisible();
 await expect(reader.getByText(body)).toBeVisible();
 await expect(reader.getByRole('textbox',{name:'Gmail search'})).toHaveCount(0);
 await expect(reader.getByRole('button',{name:'New task'})).toBeEnabled();
 await expect(reader.getByRole('button',{name:'Log Activity'})).toBeEnabled();
 await reader.getByRole('button',{name:'Link record'}).click();
 await expect(reader.getByRole('dialog',{name:'Email link actions'})).toBeVisible();
 await reader.getByRole('button',{name:'Close email actions'}).click();
 await expect(reader.getByText('Includes Reply-To',{exact:false})).toBeHidden();
 await reader.getByText(/People & addresses/).click();
 await reader.getByText(/Detected email addresses/).click();
 await expect(reader.getByText('Includes Reply-To',{exact:false})).toBeVisible();
 await page.screenshot({path:testInfo.outputPath('reader.png')});
 const back=reader.getByRole('button',{name:'Back to mail',exact:false});
 if(await page.evaluate(()=>matchMedia('(max-width:780px)').matches)){
  await expect(workspace.getByRole('region',{name:'Gmail search results'})).toBeHidden();
  await back.click();
  await expect(row).toBeFocused();
 }else{
  await expect(workspace.getByRole('region',{name:'Gmail search results'})).toBeVisible();
  await expect.poll(()=>workspace.locator('.ss-email-content').evaluate(element=>
   element.getBoundingClientRect().bottom<=innerHeight)).toBe(true);
  await expect.poll(()=>workspace.locator('.ss-email-thread-list').evaluate(element=>
   element.scrollHeight>element.clientHeight)).toBe(true);
 }
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 expect(requests.every(method=>method==='GET')).toBe(true);
 expect(sizes.every(size=>size==='50')).toBe(true);
});

test('Email can add a reviewed Project Action and update the same milestone by date',async({page})=>{
 const requests:string[]=[];
 await page.route('**/*',route=>{
  const host=new URL(route.request().url()).hostname;
  return host==='127.0.0.1'||host==='localhost'?route.continue():route.abort();
 });
 await page.route(url=>url.pathname==='/src/services/projectActionRepository.ts'&&!url.search,route=>
  route.fulfill({contentType:'application/javascript',body:`
   export * from '/src/services/projectActionRepository.ts?email-qc-base';
   let current={revision:null,rows:[]};
   export async function loadProjectActions(scope){
    if(scope.mode!=='cloud'||scope.dealId!=='qc-action-deal')throw Error('Wrong deal scope');
    return structuredClone(current);
   }
   export async function saveProjectActions(scope,previous,rows){
    if(scope.mode!=='cloud'||scope.dealId!=='qc-action-deal'||previous.revision!==current.revision)
     throw Error('Stale checklist');
    current={revision:crypto.randomUUID(),rows:structuredClone(rows)};
    sessionStorage.setItem('qc-project-action-evidence',JSON.stringify(current.rows));
    return structuredClone(current);
   }
  `}));
 await page.route('https://gmail.googleapis.com/**',async route=>{
  const url=new URL(route.request().url());
  requests.push(route.request().method());
  await route.fulfill({json:url.pathname.endsWith('/threads')?{threads:[{id:'thread-1'}]}:{
   id:'thread-1',messages:[{id:'message-1',internalDate:String(Date.now()),snippet,payload:{
    mimeType:'text/plain',headers:[{name:'Subject',value:subject},{name:'From',value:from},
     {name:'To',value:mailbox}],body:{data:Buffer.from('Countertop install is April 21, 2027.').toString('base64url')},
   }}],
  }});
 });
 await openEmail(page);
 await connectFixture(page);
 await page.evaluate(async ()=>{
  const {useCrmStore}=await import(String('/src/store/crmStore.ts'));
  useCrmStore.setState({projects:[{id:'qc-action-deal',name:'Jamestown QA',stage:'Closed Won',
   createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}]});
 });
 const workspace=page.getByRole('region',{name:'Connected Email'});
 await workspace.getByRole('button',{name:/Morgan Cabinetry.*Jamestown cabinet schedule/}).click();
 const add=workspace.getByRole('button',{name:'Add to Project Actions',exact:true});
 await add.click();
 const form=workspace.getByRole('form',{name:'Email to Project Actions'});
 const check=form.getByRole('checkbox',{name:'I’ve reviewed the milestone and date.'});
 await form.getByRole('combobox',{name:'Deal',exact:true}).selectOption('qc-action-deal');
 const date=form.getByLabel('Due date',{exact:true});
 await expect(date).toHaveValue('2027-04-21');
 await form.getByLabel('Title',{exact:true}).fill('Abandoned milestone');
 await form.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(form).toBeHidden();
 await add.click();
 await form.getByRole('combobox',{name:'Deal',exact:true}).selectOption('qc-action-deal');
 await expect(form.getByLabel('Title',{exact:true})).not.toHaveValue('Abandoned milestone');
 await expect(form.getByRole('button',{name:'Add milestone',exact:true})).toBeDisabled();
 await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('qc-project-action-evidence'))).toBeNull();
 await form.getByLabel('Title',{exact:true}).fill('Building 5 installation');
 await check.check();
 await form.getByRole('button',{name:'Add milestone',exact:true}).click();
 await expect(workspace.getByText('Project milestone saved. Source email linked in this browser.')).toBeVisible();
 await add.click();
 await form.getByRole('combobox',{name:'Deal',exact:true}).selectOption('qc-action-deal');
 await expect(form.getByText('This email is already linked',{exact:false})).toBeVisible();
 await form.getByLabel('New due date',{exact:true}).fill('2027-04-28');
 await expect(form.locator('.ss-email-milestone-diff')).toContainText('2027-04-21 → New: 2027-04-28');
 await expect(form.getByRole('button',{name:'Update milestone date'})).toBeDisabled();
 await check.check();
 await form.getByRole('button',{name:'Update milestone date'}).click();
 await expect(form).toBeHidden();
 const rows=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('qc-project-action-evidence')??'[]'));
 expect(rows).toHaveLength(1);
 expect(rows[0]).toMatchObject({title:'Building 5 installation',dueDate:'2027-04-28',notes:''});
 expect(JSON.stringify(rows)).not.toMatch(/thread-1|example\.test|Countertop install is/);
 expect(requests.every(method=>method==='GET')).toBe(true);
});
