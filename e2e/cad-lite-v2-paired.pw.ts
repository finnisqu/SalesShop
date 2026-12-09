import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {pathToFileURL} from 'node:url';
const prod=process.env.VITE_CAD_LITE_EMBED_ORIGIN==='https://app.salesshop.work';
const parent=prod?'https://app.salesshop.work':'https://sales-staging.salesshop.work';
const cad=prod?'https://cad.salesshop.work':'https://cadlitedev.salesshop.work';
const frameTitle=prod?'CAD Lite':'CAD Lite Dev';
const output=process.env.CAD_V2_DIST ?? '';
const workerFile=process.env.CAD_V2_GATEWAY;
const password='fixture-only-CAD-browser-check-123';
const types:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'};
for(const withSeams of [false,true])test('two real bundles preserve CAD hierarchy and revision'+(withSeams?' with seams':''),async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 test.skip(!output,'Provide the exact CAD candidate web dist with CAD_V2_DIST.');
 const reference=JSON.parse(await readFile(resolve('src/services/fixtures/cad-lite-classic-v159-project.json'),'utf8'));
 const first=reference.layouts[0];
 const piece=first.pieces[0];
 reference.project.name='RC fixture apartment';
 reference.project.notes='QC only drawing note';
 first.name='Unit A';first.quantity=2;
 first.pieces=[{...piece,name:'Island top',w:81.997,h:25.5,pieceGroupId:'group-qc',pieceGroupName:'Island'}];
 if(withSeams){
  // Two actual CAD-schema fabrication fragments, with distinct slab positions,
  // reconstruct one design top; the marker in the second fragment stays planned.
  const [top]=first.pieces;
  const cut={id:'cut-fixture',kind:'seam',sourceSeamId:'first-cut',sourceName:top.name,orientation:'vertical'};
  first.pieces=[
   {...top,id:'first-fragment',name:'Island top A',x:10,y:20,rotation:0,w:31.247,
    assemblyLinks:[{...cut,matePieceId:'second-fragment',side:'right',mateSide:'left'}]},
   {...top,id:'second-fragment',name:'Island top B',x:41.247,y:20,rotation:0,w:50.75,
    slabPlacement:{x:110,y:5,rotation:90},
    pieceSeams:[{id:'second-planning',orientation:'vertical',reference:'left',offset:12.125}],
    assemblyLinks:[{...cut,matePieceId:'first-fragment',side:'left',mateSide:'right'}]},
  ];
 }
 reference.layouts.push({...structuredClone(first),id:'v2-qc-2',name:'Unit B',quantity:3,
  areas:[{id:'v2-bath',name:'Bath'}],activeAreaId:'v2-bath',
  pieces:[{...piece,id:'v2-top-2',areaId:'v2-bath',name:'Vanity',w:48,h:24}]});
 const worker=workerFile?(await import(pathToFileURL(workerFile).href)).default:undefined;
 const assets=async (u:URL)=>{
  const filename=resolve(output,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!filename.startsWith(output+'/'))return new Response(null,{status:404});
  try{return new Response(await readFile(filename),{headers:{'Content-Type':types[extname(filename)]||'application/octet-stream'}});}
  catch{return new Response(null,{status:404});}
 };
 const workerEnv={
  CAD_LITE_PASSWORD:password,CAD_LITE_SALESSHOP_FRAME_ORIGIN:parent,
  ASSETS:{fetch:(req:Request)=>assets(new URL(req.url))},
 };
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===parent)return r.fulfill({response:await r.fetch({url:new URL(u.pathname+u.search,baseURL).href})});
  if(u.origin!==cad)return r.abort();
  const method=r.request().method();
  const res:Response=worker?await worker.fetch(new Request(u,{method,headers:await r.request().allHeaders(),
   ...(method==='POST'?{body:r.request().postData()??''}:{})}),workerEnv):await assets(u);
  const headers=Object.fromEntries(res.headers.entries());
  if(!worker)headers['content-security-policy']="frame-ancestors "+parent;
  await r.fulfill({status:res.status,headers,body:Buffer.from(await res.arrayBuffer())});
 });
 if(worker){
  await page.goto(cad+'/');
  await expect(page.getByRole('button',{name:'Unlock workspace'})).toBeVisible();
  // Simulated routes do not follow the Worker's Set-Cookie redirect reliably.
  // Exercise the real Worker login, then install its synthetic session in
  // Chromium so the exact Worker still gates all embedded page/asset requests.
  const loginUrl=cad+'/_cad-auth/login';
  const form:Response=await worker.fetch(new Request(loginUrl),workerEnv);
  const csrf=/name="csrf" value="([^"]+)"/.exec(await form.text())?.[1];
  if(!csrf)throw new Error('No test login token');
  const login:Response=await worker.fetch(new Request(loginUrl,{method:'POST',
   headers:{'Content-Type':'application/x-www-form-urlencoded'},
   body:new URLSearchParams({password,csrf})}),workerEnv);
  expect(login.status).toBe(303);
  const cookie=login.headers.get('Set-Cookie')?.split(';')[0]??'';
  const separator=cookie.indexOf('=');
  if(separator<1)throw new Error('No test CAD session');
  await page.context().addCookies([{name:cookie.slice(0,separator),value:cookie.slice(separator+1),
   url:cad,secure:true,httpOnly:true,sameSite:'Lax'}]);
  await page.reload();
  await expect(page.getByText('Workspace ready',{exact:true})).toBeVisible();
 }
 await page.goto(parent+'/home');
 if(info.project.name==='phone-390')await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'CAD Lite',exact:true}).click();
 await page.getByRole('button',{name:'Load CAD Lite here'}).click();
 const frame=page.frameLocator(`iframe[title="${frameTitle}"]`);
 await expect(frame.getByText('Workspace ready',{exact:true})).toBeVisible();
 const cadDialog=frame.getByRole('dialog',{name:'Confirm CAD Lite action',exact:true});
 await frame.locator('#lc-project-file-input').setInputFiles({name:'v2-fixture.cadlite.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(reference))});
 await cadDialog.getByRole('button',{name:'Continue',exact:true}).click();
 const choose=async (menu:string,name:string)=>{
   await frame.getByRole('button',{name:new RegExp('^'+menu+'[ \\u25BE]*$')}).click();
   await frame.getByRole('menuitem',{name,exact:true}).click();
 };
 await choose('IMPORT','Save Project');
 await choose('EXPORT','Send to SalesShop');
 const dialog=page.getByRole('dialog',{name:'Review CAD Lite drawing'});
 await expect(dialog.getByText(/R0/)).toBeVisible();
 await expect(dialog.getByText("53.04",{exact:true})).toBeVisible();
 const topRow=dialog.getByRole('row').filter({hasText:'Island top'});
 await expect(topRow).toHaveCount(1);
 await expect(topRow.getByRole('cell',{name:'81.997',exact:true})).toBeVisible();
 await expect(topRow.getByRole('cell',{name:'25.5',exact:true})).toBeVisible();
 await expect(topRow.getByRole('cell',{name:'2',exact:true})).toBeVisible();
 if(withSeams){
  await expect(topRow).toContainText('Cut: 31.247″ from left');
  await expect(topRow).toContainText('Planned: 43.372″ from left');
 }
 await expect(dialog.getByRole('row',{name:/Vanity 3 48 24/})).toBeVisible();
 await expect(dialog.getByText('QC-only revision notes',{exact:true})).toHaveCount(0);
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await expect(page).toHaveURL(parent+'/cad-lite');
 await choose('EXPORT','Send to SalesShop');
 await dialog.getByRole('button',{name:'Create draft with takeoffs'}).click();
 await expect(page).toHaveURL(/\/quotes\/quote_/);
 await expect(page.getByRole('textbox',{name:'Quote title',exact:true})).toHaveValue('RC fixture apartment');
 const proofUrl=page.url();await page.reload();await expect(page).toHaveURL(proofUrl);
 await expect(page.getByRole('textbox',{name:'Quote title',exact:true})).toHaveValue('RC fixture apartment');
 const beta=page.getByRole('main',{name:'Quotes mobile beta'}), views=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await views.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(2);
 await expect(beta.locator('.qqt-piece-group-heading')).toContainText('Island');
 if(withSeams){
  await beta.getByRole('button',{name:info.project.name==='phone-390'?/More options for Unit A.*piece/i:/More settings for Unit A.*piece/i}).last().click();
  const piece=page.getByRole('dialog',{name:'Edit Island top'});
  await expect(piece.getByText('Cut: 31.247″ from left')).toBeVisible();
  await expect(piece.getByText('Planned: 43.372″ from left')).toBeVisible();
 }
});
