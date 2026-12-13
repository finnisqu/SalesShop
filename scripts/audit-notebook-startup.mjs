// Optional reproducible production bundle check. No deploy, cloud calls or
// generated artifacts; the Vite plugin examines the actual output graph.
import {build} from 'vite';
import {gzipSync} from 'node:zlib';

await build({
 build:{write:false},
 plugins:[{
  name:'notebook-startup-audit',
  generateBundle(_options,bundle){
   const chunks=Object.values(bundle).filter(item=>item.type==='chunk');
   const entry=chunks.find(chunk=>chunk.isEntry&&chunk.facadeModuleId?.endsWith('/index.html'));
   if(!entry)throw new Error('Missing SalesShop application entry');
   const byName=new Map(chunks.map(chunk=>[chunk.fileName,chunk]));
   const eager=new Set();
   function visit(chunk){
    if(eager.has(chunk))return;
    eager.add(chunk);
    for(const name of chunk.imports){
     const next=byName.get(name);
     if(next)visit(next);
    }
   }
   visit(entry);
   const isRichText=id=>/node_modules\/(?:@tiptap\/|prosemirror-)/.test(id.replaceAll('\\','/'));
   const richTextModules=items=>[...new Set([...items].flatMap(chunk=>Object.keys(chunk.modules).filter(isRichText)))];
   const eagerCssNames=[...new Set([...eager].flatMap(chunk=>[...(chunk.viteMetadata?.importedCss??[])]))];
   if(!eagerCssNames.length)throw new Error('No initial SalesShop styles found; check the Vite manifest metadata');
   const eagerStyles=eagerCssNames.map(name=>{
    const asset=bundle[name];
    if(!asset||asset.type!=='asset')throw new Error('Missing initial style asset: '+name);
    return Buffer.from(asset.source);
   });
   const eagerEditor=richTextModules(eager);
   const allEditor=richTextModules(chunks);
   console.log('Notebook startup audit',JSON.stringify({
    staticChunks:[...eager].map(chunk=>chunk.fileName),
    initialJavaScriptBytes:[...eager].reduce((total,chunk)=>total+Buffer.byteLength(chunk.code),0),
    initialJavaScriptGzipBytes:[...eager].reduce((total,chunk)=>total+gzipSync(chunk.code,{level:9}).length,0),
    staticStyleAssets:eagerCssNames,
    initialCssBytes:eagerStyles.reduce((total,css)=>total+css.length,0),
    initialCssGzipBytes:eagerStyles.reduce((total,css)=>total+gzipSync(css,{level:9}).length,0),
    richTextModulesInStartup:eagerEditor.length,
    richTextModulesTotal:allEditor.length,
   },null,2));
   if(!allEditor.length)throw new Error('No rich-text modules found; check the audit matcher');
   if(eagerEditor.length)throw new Error('Rich-text runtime leaked into startup: '+eagerEditor.join(', '));
  },
 }],
});
