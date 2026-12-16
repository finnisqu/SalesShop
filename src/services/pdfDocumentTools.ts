import {getDocument,GlobalWorkerOptions,type PDFDocumentProxy,type PDFPageProxy} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {PDFDocument,degrees,rgb,type PDFImage} from 'pdf-lib';
import {parsePdfPages,pdfRegionPlacement,rasterSize,validRegion,type PdfRegion} from './pdfToolGeometry';

GlobalWorkerOptions.workerSrc=workerUrl;
export type PdfMode='merge'|'extract'|'mask'|'remove'|'brand'|'compress';
export const MAX_INPUT_BYTES=150*1024*1024;
export function checkPdfFiles(files:readonly File[]){
 if(!files.length)throw Error('Choose at least one PDF.');
 if(files.some(f=>!/\.pdf$/i.test(f.name)))throw Error('Choose PDF files only.');
 if(files.reduce((sum,f)=>sum+f.size,0)>MAX_INPUT_BYTES)throw Error('Input exceeds 150 MB. Work in smaller batches.');
}
export function openPdf(file:File){
 return file.arrayBuffer().then(data=>getDocument({data:new Uint8Array(data)}));
}
export async function renderPdfPage(page:PDFPageProxy,scale:number,canvas:HTMLCanvasElement){
 const viewport=page.getViewport({scale});
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 const canvasContext=canvas.getContext('2d',{alpha:false});
 if(!canvasContext)throw Error('Canvas is unavailable.');
 await page.render({canvas,canvasContext,viewport,background:'white'}).promise;
 return viewport;
}
function canvasBytes(canvas:HTMLCanvasElement,mime='image/png',quality?:number):Promise<ArrayBuffer>{
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
  if(!blob){reject(Error('Could not encode the cleaned page.'));return;}
  blob.arrayBuffer().then(resolve,reject);
 },mime,quality));
}
export type PdfJob={files:readonly File[];mode:PdfMode;range:string;region:PdfRegion|null;
 dpi:number;quality?:number;logo:File|null;signal:AbortSignal;progress:(done:number,total:number)=>void};
function checkAbort(signal:AbortSignal){if(signal.aborted)throw Error('PDF processing cancelled.');}
async function loadLogo(out:PDFDocument,file:File|null):Promise<PDFImage|null>{
 if(!file)return null;
 if(file.size>5*1024*1024)throw Error('Logo must be 5 MB or smaller.');
 const bytes=await file.arrayBuffer();
 if(/\.png$/i.test(file.name))return out.embedPng(bytes);
 if(/\.jpe?g$/i.test(file.name))return out.embedJpg(bytes);
 throw Error('Use a PNG or JPEG logo.');
}
export async function exportPdf(job:PdfJob):Promise<Uint8Array>{
 const {files,mode,range,region,dpi,signal,progress}=job;
 checkPdfFiles(files);checkAbort(signal);
 if(mode!=='merge'&&files.length!==1)throw Error('Choose exactly one PDF for this tool.');
 if(['mask','remove','brand'].includes(mode)&&!validRegion(region))throw Error('Select the logo or branding area.');
 if(mode==='brand'&&!job.logo)throw Error('Choose a branding image.');
 const out=await PDFDocument.create();
 if(mode==='merge'||mode==='extract'){
  const sources:PDFDocument[]=[];
  for(const file of files){checkAbort(signal);sources.push(await PDFDocument.load(await file.arrayBuffer()));}
  const indexes=sources.map(doc=>parsePdfPages(mode==='merge'?'all':range,doc.getPageCount()).map(p=>p-1));
  const total=indexes.reduce((s,p)=>s+p.length,0);
  let done=0;progress(0,total);
  for(let i=0;i<sources.length;i++){
   checkAbort(signal);
   const pages=await out.copyPages(sources[i],indexes[i]);
   for(const page of pages){checkAbort(signal);out.addPage(page);progress(++done,total);}
  }
 }else{
  const task=await openPdf(files[0]);let doc:PDFDocumentProxy|undefined;
  try{
   doc=await task.promise;checkAbort(signal);
   const pages=parsePdfPages(mode==='compress'?'all':range,doc.numPages),selected=new Set(pages);
   const logo=mode==='remove'||mode==='compress'?null:await loadLogo(out,job.logo);
   if(mode==='remove'&&job.logo&&(job.logo.size>5*1024*1024||!/\.(png|jpe?g)$/i.test(job.logo.name)))throw Error('Choose a PNG or JPEG logo up to 5 MB.');
   // True removal rebuilds EVERY page from rendered pixels. Never copy the
   // source objects/attachments into this output, even for unselected pages.
   // This avoids residual shared image streams and hidden source content.
   if(mode==='remove'||mode==='compress'){
    if(!(mode==='compress'?[100,150,200,300]:[150,200,300]).includes(dpi))throw Error('Choose a supported DPI.');
    const quality=job.quality??0.85;
    if(mode==='compress'&&(!Number.isFinite(quality)||quality<0.4||quality>1))throw Error('Choose JPEG quality 40–100%.');
    let encodedTotal=0;progress(0,doc.numPages);
    const logoBitmap=mode==='remove'&&job.logo?await createImageBitmap(job.logo):null;
    try{
     for(let n=1;n<=doc.numPages;n++){
      checkAbort(signal);const page=await doc.getPage(n),base=page.getViewport({scale:1});
      rasterSize(base.width,base.height,dpi);
      const canvas=document.createElement('canvas');
      try{
       await renderPdfPage(page,dpi/72,canvas);checkAbort(signal);
       if(mode==='remove'&&selected.has(n)&&region){
        const ctx=canvas.getContext('2d')!;
        const x=Math.floor(region.x*canvas.width),y=Math.floor(region.y*canvas.height),
         w=Math.ceil((region.x+region.width)*canvas.width)-x,
         h=Math.ceil((region.y+region.height)*canvas.height)-y;
        ctx.fillStyle='white';ctx.fillRect(x,y,w,h);
        if(logoBitmap){
         const scale=Math.min(w/logoBitmap.width,h/logoBitmap.height);
         ctx.drawImage(logoBitmap,x+(w-logoBitmap.width*scale)/2,y+(h-logoBitmap.height*scale)/2,logoBitmap.width*scale,logoBitmap.height*scale);
        }
       }
       const bytes=await canvasBytes(canvas,mode==='compress'?'image/jpeg':'image/png',mode==='compress'?quality:undefined);encodedTotal+=bytes.byteLength;
       if(encodedTotal>200*1024*1024)throw Error('Output is too large. Try a lower DPI or smaller packet.');
       const image=mode==='compress'?await out.embedJpg(bytes):await out.embedPng(bytes),target=out.addPage([base.width,base.height]);
       target.drawImage(image,{x:0,y:0,width:base.width,height:base.height});
      }finally{canvas.width=0;canvas.height=0;page.cleanup();}
      progress(n,doc.numPages);
      if(n%4===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
     }
    }finally{logoBitmap?.close();}
   }else{
    // Visual masking and branding preserve the original page content.
    // A white rectangle is NOT redaction: original marks remain recoverable.
    const source=await PDFDocument.load(await files[0].arrayBuffer());
    if(source.getPageCount()!==doc.numPages)throw Error('PDF engines disagree on page count.');
    const copied=await out.copyPages(source,source.getPageIndices());
    copied.forEach(page=>out.addPage(page));let done=0;progress(0,pages.length);
    for(const n of pages){
     checkAbort(signal);
     const page=await doc.getPage(n),viewport=page.getViewport({scale:1});
     const p=pdfRegionPlacement(region!,viewport),target=copied[n-1];
     const rotate=degrees(p.angle);
     if(mode==='mask')target.drawRectangle({x:p.x,y:p.y,width:p.width,height:p.height,rotate,color:rgb(1,1,1)});
     if(logo){
      const scale=Math.min(p.width/logo.width,p.height/logo.height),w=logo.width*scale,h=logo.height*scale;
      const rad=p.angle*Math.PI/180,dx=(p.width-w)/2,dy=(p.height-h)/2;
      target.drawImage(logo,{x:p.x+dx*Math.cos(rad)-dy*Math.sin(rad),y:p.y+dx*Math.sin(rad)+dy*Math.cos(rad),width:w,height:h,rotate});
     }
     page.cleanup();progress(++done,pages.length);
    }
   }
  }finally{await task.destroy();}
 }
 checkAbort(signal);
 return out.save();
}
