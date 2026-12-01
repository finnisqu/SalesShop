import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
const quote=readFileSync(new URL('../components/QuotesMobileBeta.tsx',import.meta.url),'utf8');
const library=readFileSync(new URL('../../e2e/sales-document-library.pw.ts',import.meta.url),'utf8');
const home=readFileSync(new URL('../../e2e/home-journey.pw.ts',import.meta.url),'utf8');
const create=readFileSync(new URL('../../e2e/sales-document-templates.pw.ts',import.meta.url),'utf8');
describe('Quick Quote current library testing contract',()=>{
 it('matches the unified header and new-document action',()=>{
  expect(quote).toContain('<WorkspaceHeader title="Records"');
  expect(quote).toContain('<RecordsSectionNav selected="quotes"');
  expect(quote).toContain('Filter quote document type');
  expect(quote).toContain('onClick={()=>setShowNewDocument(true)}>+ Document</button>');
  expect(library).toContain("getByRole('heading',{name:'Records',exact:true})");
  expect(library).toContain("getByRole('combobox',{name:'Filter quote document type'})");
  expect(library).toContain("getByRole('button',{name:/^\\+ Document$/})");
 });
 it('checks the actual visible library on HOME return, including the mobile layout',()=>{
  expect(home).toContain("editor.locator('.qmb-quote-editor')).toHaveCount(0)");
  expect(home).toContain("editor.getByText('Home journey quote',{exact:true}).filter({visible:true})).toBeVisible()");
  expect(create).toContain("getByRole('heading',{name:'Records',exact:true})");
  expect(home).not.toContain("heading',{name:'Sales Documents'");
 });
});
