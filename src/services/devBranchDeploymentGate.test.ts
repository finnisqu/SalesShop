import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const workflow=(name:string)=>readFileSync(join(process.cwd(),'.github/workflows',name),'utf8');
const triggers=(name:string)=>workflow(name).split(/\non:\s*\n/)[1]?.split(/\n(?:permissions|concurrency|jobs):/)[0]??'';
const eventNames=(source:string)=>Array.from(source.matchAll(/^  ([a-z_]+):/gm),match=>match[1]);
describe('GitHub Actions manual release checks and Cloudflare hosting',()=>{
 it('keeps release checks available on demand without spending Actions quota on every push',()=>{
   for(const name of ['react-foundation.yml','navigation-smoke.yml','pricing-schedule-qc.yml',
     'visual-qc.yml','private-quote-rls-qc.yml','private-deal-roles-qc.yml']){
     const on=triggers(name);
     expect(eventNames(on),name).toEqual(['workflow_dispatch']);
   }
 });
 it('keeps credentialed staging manual and isolated',()=>{
   const name='supabase-staging-privacy-matrix.yml',on=triggers(name);
   expect(eventNames(on)).toEqual(['workflow_dispatch']);
   expect(workflow(name)).toContain('environment: sales-shop-privacy-staging');
 });
 it('tests and builds without publishing through obsolete GitHub Pages',()=>{
   const source=workflow('react-foundation.yml');
   expect(source).toContain('run: npm test');
   expect(source).toContain('run: npm run build');
   expect(source).toContain("VITE_BASE_PATH: '/'");
   expect(source).not.toContain('actions/deploy-pages');
   expect(source).not.toContain('actions/configure-pages');
   expect(source).not.toContain('dist/CNAME');
   expect(source).not.toMatch(/^  deploy:/m);
 });
});
