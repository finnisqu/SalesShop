import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const directory=new URL('./',import.meta.url);
test('the portable UI snapshot matches its declared source version',()=>{
 const manifest=JSON.parse(readFileSync(new URL('shared-ui.lock.json',directory),'utf8')) as {files:Record<string,string>};
 expect(Object.keys(manifest.files).sort()).toEqual(['anchored-popup.ts','command-menu.ts']);
 for(const [file,digest] of Object.entries(manifest.files)){
  expect(createHash('sha256').update(readFileSync(new URL(file,directory))).digest('hex'),file).toBe(digest);
 }
});
