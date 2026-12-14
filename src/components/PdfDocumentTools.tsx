import {useEffect,useRef,useState,type PointerEvent} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {checkPdfFiles,exportPdf,openPdf,renderPdfPage,type PdfMode} from '../services/pdfDocumentTools';
import {parsePdfPages,regionBetween,validRegion,type PdfPoint,type PdfRegion} from '../services/pdfToolGeometry';
import './pdf-document-tools.css';
import {PdfTextPanel} from './PdfTextPanel';

const MODES:{id:PdfMode;label:string;description:string}[]=[
 {id:'mask',label:'Cover logo',description:'White overlay; keeps vectors. Original content remains recoverable.'},
 {id:'remove',label:'Remove logo',description:'Rebuilds every sheet as an image. Original PDF objects are not copied.'},
 {id:'brand',label:'Add branding',description:'Places a PNG or JPEG in the selected area without covering it.'},
 {id:'merge',label:'Merge PDFs',description:'Combine selected PDFs in the displayed order.'},
 {id:'extract',label:'Extract pages',description:'Create a separate PDF using a page range or list.'},
 {id:'compress',label:'Compress PDF',description:'Create a JPEG-based copy of every page. Best for emailing scanned or image-heavy files.'},
];
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
export function PdfDocumentTools(){
 const [mode,setMode]=useState<PdfMode>('mask');
 const [textOpen,setTextOpen]=useState(false);
 const [files,setFiles]=useState<File[]>([]);
 const [doc,setDoc]=useState<PDFDocumentProxy|null>(null);
 const [page,setPage]=useState(1);
 const [range,setRange]=useState('all');
 const [region,setRegion]=useState<PdfRegion|null>(null);
 const [dpi,setDpi]=useState(200);
 const [quality,setQuality]=useState(0.85);
 const [logo,setLogo]=useState<File|null>(null);
 const [logoUrl,setLogoUrl]=useState('');
 const [cleanPreview,setCleanPreview]=useState(false);
 const [confirmed,setConfirmed]=useState(false);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 const [progress,setProgress]=useState({done:0,total:0});
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const start=useRef<PdfPoint|null>(null);
 const controller=useRef<AbortController|null>(null);
 const fileInput=useRef<HTMLInputElement>(null);
 const first=files[0];
 const areaMode=mode==='mask'||mode==='remove'||mode==='brand';
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{
  if(!logo){setLogoUrl('');return;}
  const url=URL.createObjectURL(logo);setLogoUrl(url);
  return ()=>URL.revokeObjectURL(url);
 },[logo]);
 useEffect(()=>{
  setDoc(null);setPage(1);setReady(false);
  if(!first)return;
  let active=true;let task:Awaited<ReturnType<typeof openPdf>>|undefined;
  void (async()=>{
   try{
    const next=await openPdf(first);task=next;
    if(!active){await next.destroy();return;}
    const d=await next.promise;
    if(active)setDoc(d);
   }catch(e){if(active)setError(errorText(e));}
  })();
  return ()=>{active=false;if(task)void task.destroy().catch(()=>{});};
 },[first]);
 useEffect(()=>{
  setReady(false);if(!doc)return;
  let active=true;
  void (async()=>{
   try{
    const pdfPage=await doc.getPage(page);
    if(!active)return;
    const base=pdfPage.getViewport({scale:1}),canvas=document.createElement('canvas');
    const scale=Math.min(2,1600/Math.max(base.width,base.height));
    await renderPdfPage(pdfPage,scale,canvas);
    if(active&&canvasRef.current){
     const target=canvasRef.current;target.width=canvas.width;target.height=canvas.height;
     const ctx=target.getContext('2d');if(!ctx)throw Error('Preview canvas unavailable.');
     ctx.drawImage(canvas,0,0);setReady(true);
    }
    canvas.width=0;canvas.height=0;
   }catch(e){if(active)setError(errorText(e));}
  })();
  return ()=>{active=false;};
 },[doc,page]);
 function selectFiles(next:File[]){
  setError('');setStatus('');setConfirmed(false);setRegion(null);setReady(false);
  if(!next.length){setFiles([]);return;}
  try{checkPdfFiles(next);setFiles(next);if(next.length>1)setMode('merge');}
  catch(e){setFiles([]);setError(errorText(e));}
 }
 function chooseMode(next:PdfMode){
  setMode(next);setConfirmed(false);setStatus('');setError('');if(next==='remove'&&dpi===100)setDpi(150);
  if(next!=='merge'&&files.length>1){setFiles([]);setRegion(null);if(fileInput.current)fileInput.current.value='';}
 }
 function moveFile(index:number,offset:number){
  setFiles(prev=>{const next=[...prev];const dest=index+offset;if(dest<0||dest>=next.length)return prev;
   [next[index],next[dest]]=[next[dest],next[index]];return next;});
 }
 function point(event:PointerEvent<HTMLDivElement>):PdfPoint{
  const b=event.currentTarget.getBoundingClientRect();
  return {x:(event.clientX-b.left)/b.width,y:(event.clientY-b.top)/b.height};
 }
 function begin(event:PointerEvent<HTMLDivElement>){
  if(!areaMode||!ready||busy||event.button!==0)return;
  event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
  start.current=point(event);setRegion(regionBetween(start.current,start.current));setConfirmed(false);setCleanPreview(false);
 }
 function move(event:PointerEvent<HTMLDivElement>){
  if(start.current)setRegion(regionBetween(start.current,point(event)));
 }
 function end(event:PointerEvent<HTMLDivElement>){
  if(start.current){const r=regionBetween(start.current,point(event));setRegion(validRegion(r)?r:null);start.current=null;}
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
 }
 let pageList:number[]|null=null,rangeError='';
 if(doc&&mode!=='merge'){try{pageList=parsePdfPages(mode==='compress'?'all':range,doc.numPages);}catch(e){rangeError=errorText(e);}}
 const previewSelected=mode==='merge'||!!pageList?.includes(page);
 const canExport=files.length>0&&!!doc&&ready&&!busy&&!rangeError&&
  (mode==='merge'||files.length===1)&&(!areaMode||(validRegion(region)&&confirmed))&&
  (mode!=='brand'||!!logo)&&(mode!=='compress'||confirmed);
 async function run(){
  if(!canExport||controller.current)return;
  const abort=new AbortController();controller.current=abort;
  setBusy(true);setError('');setStatus('');setProgress({done:0,total:0});
  try{
   const bytes=await exportPdf({files,mode,range,region,dpi,quality,logo:areaMode?logo:null,signal:abort.signal,
    progress:(done,total)=>{if(!abort.signal.aborted)setProgress({done,total});}});
   if(abort.signal.aborted)return;
   const name=(mode==='merge'?'merged':files[0].name.replace(/\.pdf$/i,''))+'-'+mode+'.pdf';
   const url=URL.createObjectURL(new Blob([new Uint8Array(bytes).buffer],{type:'application/pdf'}));
   const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);
   try{link.click();}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}
   setStatus('Export generated: '+name+' ('+(bytes.byteLength/1048576).toFixed(2)+' MB; source '+(files.reduce((n,f)=>n+f.size,0)/1048576).toFixed(2)+' MB). '+(mode==='compress'&&bytes.byteLength>=files[0].size?'Output is not smaller than the original. ':'')+'Check your downloads and inspect the output.');
  }catch(e){if(!abort.signal.aborted)setError(errorText(e));}
  finally{if(controller.current===abort){controller.current=null;setBusy(false);}}
 }
 return <section className="ss-pdf-tools" aria-label="PDF document tools">
  <p>Open local PDFs, make a new copy, and download it. Source documents are never overwritten or uploaded by these tools.</p>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>PDF tool</legend>
   <div className="ss-pdf-modes" role="group" aria-label="PDF operations">
    {MODES.map(item=><button type="button" key={item.id} aria-pressed={mode===item.id} onClick={()=>chooseMode(item.id)}>{item.label}</button>)}
   </div>
   <p>{MODES.find(item=>item.id===mode)?.description}</p>
   <label>Choose PDF {mode==='merge'?'files':'file'}
    <input ref={fileInput} type="file" accept=".pdf,application/pdf" multiple={mode==='merge'} onChange={e=>selectFiles(Array.from(e.target.files??[]))}/>
   </label>
   {files.length>0&&<ol className="ss-pdf-files">{files.map((file,i)=><li key={i}>
    <span>{file.name} ({(file.size/1024/1024).toFixed(1)} MB)</span>
    {mode==='merge'&&<><button type="button" disabled={i===0} onClick={()=>moveFile(i,-1)} aria-label={'Move '+file.name+' up'}>↑</button>
     <button type="button" disabled={i===files.length-1} onClick={()=>moveFile(i,1)} aria-label={'Move '+file.name+' down'}>↓</button></>}
   </li>)}</ol>}
   {doc&&<div className="ss-pdf-controls">
    <button type="button" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button>
    <label>Page <input type="number" min={1} max={doc.numPages} value={page} onChange={e=>{
     const next=e.target.valueAsNumber;if(Number.isInteger(next)&&next>=1&&next<=doc.numPages)setPage(next);
    }}/></label><span>of {doc.numPages}{mode==='merge'?' (first file)':''}</span>
    <button type="button" disabled={page>=doc.numPages} onClick={()=>setPage(p=>p+1)}>Next</button>
   </div>}
   {doc&&mode!=='merge'&&mode!=='compress'&&<label>Pages to {mode==='extract'?'extract':'apply to'}
    <input value={range} onChange={e=>{setRange(e.target.value);setConfirmed(false);}} placeholder="all or 1-5, 8, 12"/>
    <small>{rangeError||((pageList?.length??0)+' selected pages')}</small>
   </label>}
   {areaMode&&<>
    <p>Draw a rectangle around the logo on the preview. The same proportional rectangle is applied to each selected page, including rotated sheets. Check mixed sheet sizes individually.</p>
    <div className="ss-pdf-controls">
     <button type="button" disabled={!region} onClick={()=>{setRegion(null);setConfirmed(false);}}>Clear selection</button>
     <label className="ss-pdf-check"><input type="checkbox" checked={cleanPreview} onChange={e=>setCleanPreview(e.target.checked)}/> Preview result</label>
    </div>
    <label>Replacement / branding image (PNG or JPEG{mode==='brand'?', required':', optional'})
     <input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" onChange={e=>{setLogo(e.target.files?.[0]??null);setConfirmed(false);}}/>
    </label>
    {mode==='remove'&&<label>Image export resolution
     <select value={dpi} onChange={e=>{setDpi(Number(e.target.value));setConfirmed(false);}}>
      {[150,200,300].map(value=><option key={value} value={value}>{value} DPI</option>)}
     </select>
    </label>}
    <p className="ss-pdf-warning">{mode==='mask'?'Visual cover only: underlying logo, text and images remain recoverable. Do not use for confidential redaction.':
     mode==='remove'?'Permanent visual removal: every page becomes a raster image at your chosen DPI. Searchable text, vector geometry, annotations and original page boxes are not retained; visible page size is retained. Check print scale and line detail.':
     'Branding is an overlay, not removal. Verify that the logo does not overlap drawing information.'}</p>
   </>}
   {mode==='compress'&&<>
    <p className="ss-pdf-warning">Lossy image compression: every page becomes a JPEG. Searchable text, vectors and original page boxes are lost; fine details may blur. Output is not guaranteed to be smaller. Keep the original for fabrication and measurement.</p>
    <label>Resolution <select value={dpi} onChange={e=>{setDpi(Number(e.target.value));setConfirmed(false);}}>
     {[100,150,200,300].map(value=><option key={value} value={value}>{value} DPI</option>)}</select></label>
    <label>JPEG quality <input type="range" min={0.4} max={1} step={0.05} value={quality} onChange={e=>{setQuality(e.target.valueAsNumber);setConfirmed(false);}}/>{Math.round(quality*100)}%</label>
    <label className="ss-pdf-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I understand this is a lossy viewing copy, not a fabrication master.</label>
   </>}
   {first&&<div className="ss-pdf-preview" aria-busy={!ready}>
    {!ready&&<p role="status">Rendering page…</p>}
    <div className={'ss-pdf-sheet'+(areaMode?' ss-pdf-selectable':'')} style={{display:ready?'inline-block':'none'}}
     onPointerDown={begin} onPointerMove={move} onPointerUp={end}
     onPointerCancel={()=>{start.current=null;setRegion(null);setConfirmed(false);}}>
     <canvas ref={canvasRef} aria-label={'PDF page '+page+' preview'}/>
     {areaMode&&region&&previewSelected&&<div className={'ss-pdf-region'+(cleanPreview?' ss-pdf-region-clean':'')}
      style={{left:region.x*100+'%',top:region.y*100+'%',width:region.width*100+'%',height:region.height*100+'%',
       background:cleanPreview&&mode!=='brand'?'white':undefined}}>
      {cleanPreview&&logoUrl&&<img src={logoUrl} alt="Replacement preview"/>}
     </div>}
    </div>
   </div>}
   {areaMode&&validRegion(region)&&<label className="ss-pdf-check">
    <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
    I checked the selected region across the affected pages and am authorized to change this document.
   </label>}
   {(mode==='merge'||mode==='extract')&&<p>Pages are copied without rasterization. Document-level bookmarks, signatures, forms and attachments may not survive.</p>}
   <button className="ss-pdf-export" type="button" disabled={!canExport} onClick={()=>void run()}>Export new PDF</button>
  </fieldset>
  {doc&&first&&!busy&&<>
   <button type="button" aria-expanded={textOpen} onClick={()=>setTextOpen(open=>!open)}>{textOpen?'Close text tools':'Search / extract text'}</button>
   {textOpen&&<PdfTextPanel key={first.name+':'+first.lastModified} doc={doc} filename={first.name} onPage={setPage}/>}
  </>}
  {busy&&<div role="status" className="ss-pdf-controls">
   <progress max={progress.total||1} value={progress.done}/><span>{progress.total?progress.done+' / '+progress.total+' pages':'Opening files…'}</span>
   <button type="button" onClick={()=>{controller.current?.abort();setStatus('Cancellation requested. No download will be started.');}}>Cancel</button>
  </div>}
  {error&&<p role="alert" className="ss-pdf-warning">{error}</p>}
  {status&&<p role="status">{status}</p>}
 </section>;
}
