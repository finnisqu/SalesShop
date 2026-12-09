import {expect,test,type Page} from '@playwright/test';
const parent=process.env.VITE_CAD_LITE_EMBED_ORIGIN;
const prod=parent==='https://app.salesshop.work';
const cad=prod?'https://cad.salesshop.work':'https://cadlitedev.salesshop.work';
const frameTitle=prod?'CAD Lite':'CAD Lite Dev';
const init='salesShop:cadTakeoffHierarchy:init:v2', ready='salesShop:cadTakeoffHierarchy:ready:v2', request='salesShop:cadTakeoffHierarchy:v2';
const payload={type:request,requestId:'a1234567-1234-1234-1234-123456789012',drawing:{name:'Transferred apartment',savedEntryId:null,revision:null},
 layouts:[{id:'layout-1',name:'A1',quantity:48,areas:[{id:'area-1',name:'Kitchen',splashes:0,pieces:[
  {id:'piece-1',name:'Top',kind:'rectangle',group:{id:'group-1',name:'Island'},lengthIn:60,widthIn:24,count:48}]}]},
 {id:'layout-2',name:'B1',quantity:3,areas:[{id:'area-1',name:'Bath',splashes:0,pieces:[
  {id:'piece-1',name:'Vanity',kind:'rectangle',lengthIn:48,widthIn:24,count:3}]}]}]};
const frameBody=()=>`<!doctype html><button id="send" hidden>Send to SalesShop</button>
<button id="bad" hidden>Unsupported drawing</button><script>
const host=${JSON.stringify(parent)}, payload=${JSON.stringify(payload)};
window.addEventListener('message',e=>{
 if(e.origin===host&&e.source===parent&&e.data.type===${JSON.stringify(init)})
  for(const b of document.querySelectorAll('button'))b.hidden=false;
});
parent.postMessage({type:${JSON.stringify(ready)}},host);
document.querySelector('#send').onclick=()=>parent.postMessage(payload,host);
document.querySelector('#bad').onclick=()=>parent.postMessage({...payload,requestId:crypto.randomUUID(),layouts:[{...payload.layouts[0],areas:[{
 ...payload.layouts[0].areas[0],pieces:[{id:'piece-1',name:'Curve',kind:'unsupported',reason:'non-rectangle'}]}]}]},host);
</script>`;
async function openCad(page:Page,phone:boolean){
 if(phone)await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'CAD Lite',exact:true}).click();
}
test('trusted-origin CAD handoff reviews before writing, rejects unsupported, preserves hierarchy',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 test.skip(parent!=='https://sales-staging.salesshop.work'&&parent!=='https://app.salesshop.work','Set synthetic bridge test origin.');
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin===parent)return route.fulfill({response:await route.fetch({url:new URL(url.pathname+url.search,baseURL).href})});
  if(url.origin===cad)return route.fulfill({contentType:'text/html',body:frameBody()});
  return route.abort();
 });
 const phone=info.project.name==='phone-390';
 await page.goto(parent+'/home');
 await openCad(page,phone);
 await page.getByRole('button',{name:'Load CAD Lite here'}).click();
 const frame=page.frameLocator(`iframe[title="${frameTitle}"]`);
 const dialog=page.getByRole('dialog',{name:'Review CAD Lite drawing'});
 await frame.getByRole('button',{name:'Unsupported drawing'}).click();
 await expect(dialog.getByRole('alert')).toContainText('unsupported countertop');
 await expect(dialog.getByRole('button',{name:'Create draft with takeoffs'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Cancel'}).click();
 await frame.getByRole('button',{name:'Send to SalesShop'}).click();
 await expect(dialog.getByRole('row',{name:/Island Top 48 60 24/})).toBeVisible();
 await expect(dialog.getByText('504',{exact:true})).toBeVisible();
 await dialog.getByRole('button',{name:'Create draft with takeoffs'}).click();
 await expect(page).toHaveURL(/\/quotes\/quote_/);
 await expect(page.getByRole('textbox',{name:'Quote title',exact:true})).toHaveValue('Transferred apartment');
 const beta=page.getByRole('main',{name:'Quotes mobile beta'}), views=beta.getByRole('navigation',{name:'Build Quote views'});
 if(!await views.isVisible())await beta.getByRole('button',{name:/Continue to Build Quote/}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(2);
 await expect(beta.locator('.qqt-piece-group-heading')).toContainText('Island');
});
