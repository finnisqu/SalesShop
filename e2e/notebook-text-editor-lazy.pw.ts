import {test,expect,type Page} from '@playwright/test';
import type {NotebookDocument,NotebookEntry} from '../src/types/notebook';

const storageKey='salesshop-react-notebook-v1';
const stamp='2026-12-02T12:00:00.000Z';
const entry=(id:string,title:string,contentHtml:string):NotebookEntry=>({
 id,title,contentHtml,strokes:[],objects:[],
 paperStyle:'lined',tone:'cream',texture:'classic',favorite:false,openAtStart:false,
 hidden:false,deletionLocked:false,createdAt:stamp,updatedAt:stamp,
});
const modulePattern='**/src/components/TextEditor.tsx*';
const editorSelector='.paper-prose[contenteditable="true"]';
async function prepare(page:Page,baseURL:string|undefined){
 const origin=new URL(baseURL??'http://127.0.0.1:5173').origin;
 await page.route('**/*',route=>new URL(route.request().url()).origin===origin
  ?route.continue():route.abort());
 const doc:NotebookDocument={schemaVersion:3,entries:[
  entry('qc-left','QC primary','<p>Existing primary text</p>'),
  entry('qc-right','QC companion','<p>Existing companion text</p>'),
 ],activeEntryId:'qc-left'};
 await page.addInitScript(({doc,key})=>{
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(doc));
 },{doc,key:storageKey});
}
async function navigate(page:Page,name:'Home'|'Notebook'){
 const menu=page.getByRole('button',{name:'Open SalesShop navigation'});
 if(await menu.isVisible())await menu.click();
 await page.getByRole('navigation',{name:'SalesShop sections'}).getByRole('button',{name,exact:true}).click();
}
async function persistedText(page:Page,id:string){
 return page.evaluate(({key,id})=>{
  const doc=JSON.parse(localStorage.getItem(key)??'{}');
  return doc.entries?.find((item:NotebookEntry)=>item.id===id)?.contentHtml;
 },{key:storageKey,id});
}

test('rich text loads only on Notebook access, and existing text and edits survive reload',async({page,baseURL},info)=>{
 test.skip(!['desktop-1280','phone-390'].includes(info.project.name),'Representative desktop and phone Notebook workflows');
 await prepare(page,baseURL);
 let requests=0;
 let release!:()=>void;
 const blocked=new Promise<void>(resolve=>{release=resolve;});
 await page.route(modulePattern,async route=>{requests++;await blocked;await route.continue();});
 try{
  await page.goto('/');
  await expect(page.locator('.sales-app.view-home')).toBeVisible();
  expect(requests).toBe(0);
  await navigate(page,'Notebook');
  await expect(page.locator('.paper-title')).toHaveValue('QC primary');
  await expect(page.getByRole('status').filter({hasText:'Loading text editor…'})).toBeVisible();
  await expect(page.locator(editorSelector)).toHaveCount(0);
  expect(await persistedText(page,'qc-left')).toBe('<p>Existing primary text</p>');
 }finally{release();}
 const editor=page.locator(editorSelector);
 await expect(editor).toContainText('Existing primary text');
 await editor.fill('Updated primary text');
 await expect.poll(()=>persistedText(page,'qc-left')).toContain('Updated primary text');
 if(info.project.name==='desktop-1280'){
  await page.getByRole('combobox',{name:'Open a second Notebook page'}).selectOption('qc-right');
  await expect(editor).toHaveCount(2);
  const right=page.locator('[data-notebook-pane="right"] '+editorSelector);
  await expect(right).toContainText('Existing companion text');
  await right.fill('Updated companion text');
  await expect.poll(()=>persistedText(page,'qc-right')).toContain('Updated companion text');
  expect(await persistedText(page,'qc-left')).toContain('Updated primary text');
 }
 await page.reload();
 await expect(editor.first()).toContainText('Updated primary text');
 if(info.project.name==='desktop-1280'){
  expect(await persistedText(page,'qc-right')).toContain('Updated companion text');
 }
});

test('failed text module keeps saved text intact and Notebook navigation usable',async({page,baseURL},info)=>{
 test.skip(!['desktop-1280','phone-390'].includes(info.project.name),'Representative desktop and phone failure containment');
 await prepare(page,baseURL);
 await page.route(modulePattern,route=>route.abort('failed'));
 await page.goto('/notebook');
 await expect(page.getByRole('alert').filter({hasText:'Unable to open text editor'})).toBeVisible();
 await expect(page.locator(editorSelector)).toHaveCount(0);
 await expect(page.locator('.paper-title')).toHaveValue('QC primary');
 await page.locator('.paper-title').fill('Renamed while text unavailable');
 await expect(page.locator('.paper-title')).toHaveValue('Renamed while text unavailable');
 expect(await persistedText(page,'qc-left')).toBe('<p>Existing primary text</p>');
 expect(await persistedText(page,'qc-right')).toBe('<p>Existing companion text</p>');
 await navigate(page,'Home');
 await expect(page.locator('.sales-app.view-home')).toBeVisible();
});
