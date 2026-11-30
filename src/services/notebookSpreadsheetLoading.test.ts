import {readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

const source=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');

describe('Spreadsheet startup isolation',()=>{
 it('keeps the embedded workbook editor behind a stable lazy boundary',()=>{
  const layer=source('../components/NotebookObjectLayer.tsx');
  const boundary=source('../components/NotebookSpreadsheetBoundary.tsx');
  expect(layer).toContain("import { NotebookSpreadsheetBoundary } from './NotebookSpreadsheetBoundary'");
  expect(layer).not.toContain("from './SpreadsheetObjectEditor'");
  expect(boundary).toContain("lazy(()=>import('./SpreadsheetObjectEditor')");
  expect(boundary).not.toContain("from './SpreadsheetObjectEditor'");
  expect(boundary).toContain('<Suspense fallback={<SheetPlaceholder/>}>');
  expect(boundary).toContain('<SheetErrorBoundary key={props.objectId}>');
  expect(boundary).not.toContain('location.reload(');
 });
 it('does not load Univer runtime through shared workbook JSON helpers',()=>{
  const pricing=source('./pricingSchedule.ts');
  const coreImports=pricing.match(/^import[^;]*from ['"]@univerjs\/[^'"]+['"];?/gm);
  expect(coreImports).toHaveLength(1);
  expect(coreImports?.[0]).toMatch(/^import type /);
 });
});
