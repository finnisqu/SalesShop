import {readdirSync,readFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {describe,expect,it} from 'vitest';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=(path:string)=>readFileSync(join(root,path),'utf8');
function* sourceFiles(dir:string):Generator<string>{
 for(const item of readdirSync(dir,{withFileTypes:true})){
  const path=join(dir,item.name);
  if(item.isDirectory())yield* sourceFiles(path);
  else if(item.isFile()&&/\.tsx?$/.test(item.name)&&!/\.test\.tsx?$/.test(item.name))yield path;
 }
}

describe('Notebook rich text startup isolation',()=>{
 it('uses the same stable lazy boundary in both Notebook panes',()=>{
  expect(source('App.tsx')).toContain("from './components/NotebookTextEditorBoundary'");
  expect(source('components/NotebookCompanionPage.tsx')).toContain("from './NotebookTextEditorBoundary'");
  const boundary=source('components/NotebookTextEditorBoundary.tsx');
  expect(boundary).toContain("const TextEditor=lazy(()=>import('./TextEditor')");
  expect(boundary).toContain('<DeferredEditorBoundary key={props.entry.id}');
  expect(boundary).toContain('<TextEditor {...props}/>');
 });
 it('defers the developer-only rich text runtime without changing access checks',()=>{
  const console=source('components/DeveloperConsole.tsx');
  expect(console).toContain("const HeadquartersNotebook=lazy(()=>import('../platform/HeadquartersNotebook')");
  expect(console).toContain("tab === 'notebook' && !notebookStore.error && <DeferredEditorBoundary");
  expect(console).toContain('<HeadquartersNotebook store={notebookStore}/>');
 });
 it('keeps failures local and never automatically reloads unsaved work',()=>{
  const boundary=source('components/DeferredEditorBoundary.tsx');
  expect(boundary).toContain('getDerivedStateFromError');
  expect(boundary).toContain('<Suspense fallback={loading}>');
  expect(boundary).toContain('this.state.failed?this.props.failure:this.props.children');
  expect(boundary).not.toMatch(/location\.(reload|assign|replace)\(/);
  const text=source('components/NotebookTextEditorBoundary.tsx');
  expect(text).toContain("role={failed?'alert':'status'}");
  expect(text).not.toContain('contentEditable');
 });
 it('has no eager runtime imports of Tiptap outside the two deferred editors',()=>{
  const imports:string[]=[];
  for(const path of sourceFiles(root)){
   const code=readFileSync(path,'utf8');
   const runtimeImports=code.match(/^\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+['"]@tiptap\/[^'"]+['"]/gm);
   if(runtimeImports?.length)imports.push(relative(root,path).replaceAll('\\','/'));
  }
  expect(imports.sort()).toEqual(['components/TextEditor.tsx','platform/HeadquartersNotebook.tsx']);
 });
});
