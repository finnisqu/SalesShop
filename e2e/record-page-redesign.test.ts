import {describe,expect,it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Use the same maintained contract in the full unit suite and the production
// build. The old duplicate asserted pre-Records navigation and the obsolete
// right-column layout; it also failed to parse, so no assertions ran.
describe('Records and Board release contract',()=>{
 it('passes the canonical production source gate',()=>{
  const gate=fileURLToPath(new URL('./record-page-redesign-gate.mjs',import.meta.url));
  expect(execFileSync(process.execPath,[gate],{encoding:'utf8'}))
   .toContain('Board and record-page source regression gate passed.');
 });
});
