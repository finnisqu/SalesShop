import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const parent='https://sales-staging.salesshop.work',cad='https://cadlitedev.salesshop.work';
const output=process.env.CAD_V2_DIST ?? '';
const types:Record<string,string>={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml'};
test('two real bundles send exact hierarchy and revision, preserving quote on cancel',async({page,baseURL},info)=>{
 test.skip(!['phone-390','desktop-1280'].includes(info.project.name));
 test.skip(!output,'Provide the exact CAD candidate web dist with CAD_V2_DIST.');
 const reference=JSON.parse(await readFile(resolve('src/services/fixtures/cad-lite-classic-v159-project.json'),'utf8'));
 const first=reference.layouts[0];
 const piece=first.pieces[0];
 reference.project.name='RC fixture apartment';
 reference.project.notes='QC only drawing note';
 first.name='Unit A';first.quantity=2;
 first.pieces=[{...piece,name:'Island top',w:81.997,h:25.5,pieceGroupId:'group-qc',pieceGroupName:'Island'}];
 reference.layouts.push({...structuredClone(first),id:'v2-qc-2',name:'Unit B',quantity:3,
  areas:[{id:'v2-bath',name:'Bath'}],activeAreaId:'v2-bath',
  pieces:[{...piece,id:'v2-top-2',areaId:'v2-bath',name:'Vanity',w:48,h:24}]});
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===parent)return r.fulfill({response:await r.fetch({url:new URL(u.pathname+u.search,baseURL).href})});
  if(u.origin!==cad)return r.abort();
  const filename=resolve(output,'.'+(u.pathname==='/'?'/index.html':u.pathname));
  if(!filename.startsWith(output+'/'))return r.abort();
  try{return await r.fulfill({body:await readFile(filename),contentType:types[extname(filename)]||'application/octet-stream',headers:{'content-security-policy':"frame-ancestors "+parent}});}catch{return r.fulfill({status:404});}
 });
 await page.goto(parent+'/home');
 if(info.project.name==='phone-390')await page.getByRole('button',{name:'Open SalesShop navigation'}).click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'CAD Lite',exact:true}).click();
 await page.getByRole('button',{name:'Load CAD Lite here'}).click();
 const frame=page.frameLocator('iframe[title="CAD Lite Dev"]');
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
 await expect(dialog.getByRole('row',{name:/Island Island top 2 81.997 25.5/})).toBeVisible();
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
 await views.getByRole('button',{name:/^Takeoffs/}).click();
 await expect(beta.locator('.qqt-layout-block')).toHaveCount(2);
 await expect(beta.locator('.qqt-piece-group-heading')).toContainText('Island');
});
