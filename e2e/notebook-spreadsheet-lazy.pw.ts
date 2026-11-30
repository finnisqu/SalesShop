import {test,expect,type Page} from '@playwright/test';
import type {NotebookDocument,NotebookEntry,SpreadsheetObject} from '../src/types/notebook';
import {createBlankPricingScheduleWorkbook} from '../src/services/pricingSchedule';

const storageKey='salesshop-react-notebook-v1';
const stamp='2026-11-30T12:00:00.000Z';
const entry=(id:string,title:string):NotebookEntry=>({
 id,title,contentHtml:'<p>Notebook startup QC</p>',strokes:[],objects:[],
 paperStyle:'lined',tone:'cream',texture:'classic',favorite:false,openAtStart:false,
 hidden:false,deletionLocked:false,createdAt:stamp,updatedAt:stamp,
});
const modulePattern='**/src/components/SpreadsheetObjectEditor.tsx*';

function existingSheet():SpreadsheetObject{
 const workbookData=createBlankPricingScheduleWorkbook('notebook-qc');
 const sheet=workbookData.sheets[workbookData.sheetOrder[0]];
 sheet.cellData={0:{0:{v:'Existing sheet QC'}}};
 return {id:'qc-existing',type:'spreadsheet',workbookData,x:10,y:35,width:80,height:45,rotation:0,zIndex:1,locked:false,createdAt:stamp,updatedAt:stamp};
}

async function prepare(page:Page,existingPage:'active'|'companion'){
 // No requests to production services or real customer accounts.
 await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:5173'
  ?route.continue():route.abort());
 const doc:NotebookDocument={schemaVersion:3,entries:[entry('qc-page','QC notebook'),entry('qc-other','QC companion')],activeEntryId:'qc-page'};
 doc.entries[existingPage==='active'?0:1].objects.push(existingSheet());
 await page.addInitScript(({doc,key})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(doc));
 },{doc,key:storageKey});
}

async function persistedSheets(page:Page){
 return page.evaluate(key=>{
  const doc=JSON.parse(localStorage.getItem(key)??'{}');
  return (doc.entries??[]).flatMap((item:any)=>item.objects??[]).filter((item:any)=>item.type==='spreadsheet');
 },storageKey);
}

test('Notebook sheet module is requested only when needed, and edits persist',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280','Representative desktop embedded sheet workflow');
 await prepare(page,'companion');
 let requests=0;
 page.on('request',r=>{if(r.url().includes('/src/components/SpreadsheetObjectEditor.tsx'))requests++;});
 await page.goto('/');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name:'Notebook',exact:true}).click();
 await expect(page.locator('.paper-title')).toHaveValue('QC notebook');
 expect(requests).toBe(0);
 await page.getByLabel('Insert stationery or file').click();
 await page.getByRole('button',{name:'Spreadsheet',exact:true}).click();
 const sheet=page.locator('.notebook-object-frame[data-object-type="spreadsheet"]');
 const canvas=sheet.locator('canvas:visible');
 await expect(canvas).toBeVisible({timeout:25000});
 expect(requests).toBeGreaterThan(0);
 // Select the first sheet cell and type via the actual canvas editor.
 const bounds=await canvas.boundingBox();
 expect(bounds).not.toBeNull();
 await canvas.dblclick({position:{x:75,y:30}});
 await page.keyboard.insertText('Lazy sheet QC');
 await page.keyboard.press('Enter');
 await expect.poll(async()=>JSON.stringify(await persistedSheets(page)).includes('Lazy sheet QC'),{timeout:12000}).toBe(true);
 await page.reload();
 await expect(page.locator('.paper-title')).toHaveValue('QC notebook');
 await expect(sheet.locator('canvas:visible')).toBeVisible({timeout:25000});
 await expect.poll(async()=>JSON.stringify(await persistedSheets(page)).includes('Lazy sheet QC')).toBe(true);
 // Reopen the saved object, then duplicate it. Both snapshots retain the cell.
 await sheet.locator('.spreadsheet-object-cover').click();
 await sheet.getByLabel('Object actions').click();
 await sheet.getByRole('button',{name:'Duplicate',exact:true}).click();
 await expect.poll(async()=>(await persistedSheets(page)).filter((item:any)=>JSON.stringify(item).includes('Lazy sheet QC')).length).toBe(2);
 await page.getByRole('combobox',{name:'Open a second Notebook page'}).selectOption('qc-other');
 await expect(page.locator('.paper-title')).toHaveCount(2);
 await expect(page.locator('.paper-title').nth(1)).toHaveValue('QC companion');
 await expect(sheet).toHaveCount(3);
 await expect.poll(async()=>sheet.locator('canvas:visible').count(),{timeout:25000}).toBe(3);
 await expect.poll(async()=>JSON.stringify(await persistedSheets(page)).includes('Existing sheet QC')).toBe(true);
});

test('failed sheet chunk is contained and other Notebook controls remain usable',async({page},info)=>{
 test.skip(info.project.name!=='desktop-1280'&&info.project.name!=='phone-390','Representative desktop and phone error containment');
 await prepare(page,'active');
 await page.route(modulePattern,route=>route.abort('failed'));
 await page.goto('/notebook');
 await expect(page.locator('.paper-title')).toHaveValue('QC notebook');
 const sheet=page.locator('.notebook-object-frame[data-object-type="spreadsheet"]');
 await expect(sheet.getByRole('alert')).toContainText('Unable to open spreadsheet');
 const before=await persistedSheets(page);
 expect(before).toHaveLength(1);
 expect(JSON.stringify(before)).toContain('Existing sheet QC');
 await page.locator('.paper-title').fill('Notebook still works');
 await expect(page.locator('.paper-title')).toHaveValue('Notebook still works');
 // An existing workbook remains exactly intact despite failure to load its editor.
 expect(await persistedSheets(page)).toEqual(before);
 await page.getByLabel('Insert stationery or file').click();
 await page.getByRole('button',{name:'Spreadsheet',exact:true}).click();
 await expect(sheet.getByRole('alert')).toHaveCount(2);
 const after=await persistedSheets(page);
 expect(after).toHaveLength(2);
 expect(after.find(item=>item.id==='qc-existing')).toEqual(before[0]);
});
