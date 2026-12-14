import {useEffect,useRef,useState,type PointerEvent} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {openPdf,renderPdfPage,checkPdfFiles} from '../services/pdfDocumentTools';
import {buildPdfPacket} from '../services/pdfPacketExport';
import {DEFAULT_PRESET,initialPacket,editPacket,movePacketPage,packetPositions,parsePreset,validatePreset,type PacketPage,type PacketPreset,type CropMargins,type StampPosition} from '../services/pdfPacketPlan';
import {regionBetween,validRegion,type PdfPoint} from '../services/pdfToolGeometry';
import './pdf-document-tools.css';
import './pdf-packet-workbench.css';

const message=(e:unknown)=>e instanceof Error?e.message:String(e);
function download(name:string,data:Blob){
 const url=URL.createObjectURL(data),a=document.createElement('a');
 a.href=url;a.download=name;document.body.appendChild(a);
 try{a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
function Thumbnail({doc,source,turns}:{doc:PDFDocumentProxy;source:number;turns:number}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let live=true;const scratch=document.createElement('canvas');
  void (async()=>{
   try{
    const page=await doc.getPage(source);if(!live)return;
    const base=page.getViewport({scale:1});
    await renderPdfPage(page,Math.min(1,220/Math.max(base.width,base.height)),scratch);
    if(live&&ref.current){const c=ref.current;c.width=scratch.width;c.height=scratch.height;c.getContext('2d')?.drawImage(scratch,0,0);}
   }catch{/* Source preview/export will report document errors. */}
   finally{scratch.width=0;scratch.height=0;}
  })();
  return ()=>{live=false;};
 },[doc,source]);
 return <div className="ss-packet-thumb"><canvas ref={ref} aria-hidden="true" style={{transform:'rotate('+turns*90+'deg)'}}/></div>;
}
const STAMPS=['','PRELIMINARY','FOR REVIEW','REVISED','APPROVED','FOR FABRICATION','CONFIDENTIAL'];
const POSITION:StampPosition[]=['top-left','top-right','bottom-left','bottom-right','center'];
export function PdfPacketWorkbench(){
 const [file,setFile]=useState<File|null>(null),[doc,setDoc]=useState<PDFDocumentProxy|null>(null);
 const [pages,setPages]=useState<PacketPage[]>([]),[activeId,setActiveId]=useState(0),[windowIndex,setWindowIndex]=useState(0);
 const [range,setRange]=useState('all'),[destination,setDestination]=useState(1);
 const [undo,setUndo]=useState<PacketPage[][]>([]),[redo,setRedo]=useState<PacketPage[][]>([]);
 const dragId=useRef<number|null>(null);
 const [preset,setPreset]=useState<PacketPreset>(DEFAULT_PRESET);
 const [project,setProject]=useState(''),[revision,setRevision]=useState(''),[preparedBy,setPreparedBy]=useState('');
 const [logo,setLogo]=useState<File|null>(null),[logoUrl,setLogoUrl]=useState('');
 const [preview,setPreview]=useState(false),[ready,setReady]=useState(false),[confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState({done:0,total:0}),[error,setError]=useState(''),[status,setStatus]=useState('');
 const canvas=useRef<HTMLCanvasElement>(null),start=useRef<PdfPoint|null>(null),abort=useRef<AbortController|null>(null);
 const activeIndex=pages.findIndex(p=>p.id===activeId),active=pages[activeIndex]??pages[0];
 const maxWindow=Math.max(0,Math.ceil(pages.length/12)-1),visibleWindow=Math.min(windowIndex,maxWindow);
 useEffect(()=>()=>abort.current?.abort(),[]);
 useEffect(()=>{
  if(!logo){setLogoUrl('');return;}
  const url=URL.createObjectURL(logo);setLogoUrl(url);return ()=>URL.revokeObjectURL(url);
 },[logo]);
 useEffect(()=>{
  setDoc(null);setPages([]);setActiveId(0);setReady(false);setWindowIndex(0);setDestination(1);setUndo([]);setRedo([]);
  if(!file)return;
  let live=true;let task:Awaited<ReturnType<typeof openPdf>>|undefined;
  void (async()=>{
   try{
    task=await openPdf(file);if(!live){await task.destroy();return;}
    const d=await task.promise;if(!live)return;
    const initial=initialPacket(d.numPages);setDoc(d);setPages(initial);setActiveId(initial[0].id);
   }catch(e){if(live)setError(message(e));}
  })();
  return ()=>{live=false;if(task)void task.destroy().catch(()=>{});};
 },[file]);
 const source=active?.source;
 useEffect(()=>{
  setReady(false);if(!doc||!source)return;
  let live=true;const scratch=document.createElement('canvas');
  void (async()=>{
   try{
    const page=await doc.getPage(source);if(!live)return;
    const base=page.getViewport({scale:1});
    await renderPdfPage(page,Math.min(2,1800/Math.max(base.width,base.height)),scratch);
    if(live&&canvas.current){const c=canvas.current;c.width=scratch.width;c.height=scratch.height;
     const ctx=c.getContext('2d');if(!ctx)throw Error('Preview canvas unavailable.');ctx.drawImage(scratch,0,0);setReady(true);}
   }catch(e){if(live)setError(message(e));}
   finally{scratch.width=0;scratch.height=0;}
  })();
  return ()=>{live=false;};
 },[doc,source]);
 function changePreset(patch:Partial<PacketPreset>){setPreset(p=>({...p,...patch}));setConfirmed(false);setStatus('');}
 function selectFile(next:File|null){
  setError('');setStatus('');setConfirmed(false);setRange('all');setReady(false);
  try{if(next)checkPdfFiles([next]);setFile(next);}
  catch(e){setFile(null);setError(message(e));}
 }
 function selectPage(index:number){const p=pages[index];if(!p)return;setActiveId(p.id);setDestination(index+1);setWindowIndex(Math.floor(index/12));}
 function applyPages(next:PacketPage[]){
  setPages(next);setConfirmed(false);setStatus('');
  const index=next.findIndex(p=>p.id===activeId);
  const selected=index>=0?index:Math.min(Math.max(activeIndex,0),next.length-1);
  setActiveId(next[selected].id);setDestination(selected+1);setWindowIndex(Math.floor(selected/12));
 }
 function changePages(next:PacketPage[]){setUndo(prev=>[...prev.slice(-49),pages]);setRedo([]);applyPages(next);}
 function undoPages(){if(!undo.length)return;setRedo(prev=>[...prev.slice(-49),pages]);applyPages(undo[undo.length-1]);setUndo(prev=>prev.slice(0,-1));}
 function redoPages(){if(!redo.length)return;setUndo(prev=>[...prev.slice(-49),pages]);applyPages(redo[redo.length-1]);setRedo(prev=>prev.slice(0,-1));}
 function perform(action:'left'|'right'|'delete'|'duplicate',single=false){
  try{setError('');changePages(editPacket(pages,single?[Math.max(activeIndex,0)]:packetPositions(range,pages.length),action));}
  catch(e){setError(message(e));}
 }
 function moveTo(index:number){
  try{setError('');changePages(movePacketPage(pages,Math.max(activeIndex,0),index));}catch(e){setError(message(e));}
 }
 function point(e:PointerEvent<HTMLDivElement>):PdfPoint{
  const r=e.currentTarget.getBoundingClientRect();return {x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height};
 }
 function begin(e:PointerEvent<HTMLDivElement>){
  if(!ready||busy||e.button!==0)return;e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
  const p=point(e);start.current=p;changePreset({mask:regionBetween(p,p)});setPreview(false);
 }
 function move(e:PointerEvent<HTMLDivElement>){if(start.current)changePreset({mask:regionBetween(start.current,point(e))});}
 function end(e:PointerEvent<HTMLDivElement>){
  if(start.current){const r=regionBetween(start.current,point(e));changePreset({mask:validRegion(r)?r:null});start.current=null;}
  if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
 }
 function savePreset(){
  try{const p=validatePreset(preset);download('salesshop-pdf-preset.json',new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));setStatus('Preset export created. No document or image data included.');setError('');}
  catch(e){setError(message(e));}
 }
 async function loadPreset(next:File|null){
  if(!next)return;
  try{if(next.size>20000)throw Error('Preset is too large.');setPreset(parsePreset(await next.text()));setConfirmed(false);setStatus('Preset loaded. Review placement on this document.');setError('');}
  catch(e){setError(message(e));}
 }
 let configError='';
 try{validatePreset(preset);}catch(e){configError=message(e);}
 const canExport=!!file&&!!doc&&ready&&pages.length>0&&!busy&&!configError&&confirmed&&(!logo||!!preset.mask);
 async function run(){
  if(!canExport||!file||abort.current)return;
  const controller=new AbortController();abort.current=controller;setBusy(true);setError('');setStatus('');setProgress({done:0,total:0});
  try{
   const input=await file.arrayBuffer();
   const bytes=await buildPdfPacket({source:input,pages,preset,project,revision,preparedBy,
    logo:logo?{name:logo.name,bytes:await logo.arrayBuffer()}:undefined,signal:controller.signal,
    progress:(done,total)=>{if(!controller.signal.aborted)setProgress({done,total});}});
   if(controller.signal.aborted)return;
   const name=file.name.replace(/\.pdf$/i,'')+'-prepared.pdf';
   download(name,new Blob([new Uint8Array(bytes).buffer],{type:'application/pdf'}));
   setStatus('Export created: '+name+' ('+(bytes.byteLength/1048576).toFixed(2)+' MB; source '+(file.size/1048576).toFixed(2)+' MB). Review before sharing.');
  }catch(e){if(!controller.signal.aborted)setError(message(e));}
  finally{if(abort.current===controller){abort.current=null;setBusy(false);}}
 }
 return <section className="ss-packet-workbench ss-pdf-tools" aria-label="PDF packet workbench">
  <h3>Packet workbench</h3>
  <p>Organize and prepare a complete drawing packet in one browser-local export. The original file is never overwritten. All edits remain vector-preserving, including visual covers (not secure redaction).</p>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>1. Source & page organization</legend>
   <label>PDF packet <input type="file" accept=".pdf,application/pdf" onChange={e=>selectFile(e.target.files?.[0]??null)}/></label>
   {file&&!doc&&!error&&<p role="status">Opening PDF…</p>}
   {doc&&active&&<>
    <div className="ss-pdf-controls">
     <strong>{pages.length} output sheets · {doc.numPages} source sheets</strong>
     <button type="button" disabled={!undo.length} onClick={undoPages}>Undo</button>
     <button type="button" disabled={!redo.length} onClick={redoPages}>Redo</button>
     <button type="button" onClick={()=>{changePages(initialPacket(doc.numPages));setRange('all');}}>Reset page order</button>
    </div>
    <div className="ss-pdf-controls">
     <button type="button" disabled={visibleWindow===0} onClick={()=>setWindowIndex(visibleWindow-1)}>Previous thumbnails</button>
     <span>{visibleWindow+1} of {maxWindow+1}</span>
     <button type="button" disabled={visibleWindow===maxWindow} onClick={()=>setWindowIndex(visibleWindow+1)}>Next thumbnails</button>
    </div>
    <p>Drag thumbnails to reorder within this group, or use Move to for any position. Undo and redo apply to page organization.</p>
    <div className="ss-packet-grid">{pages.slice(visibleWindow*12,visibleWindow*12+12).map((p,i)=>
     <button type="button" key={p.id} aria-pressed={p.id===active.id} onClick={()=>selectPage(visibleWindow*12+i)}
      draggable={!busy} onDragStart={e=>{dragId.current=p.id;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',String(p.id));}}
      onDragOver={e=>{if(dragId.current!==null){e.preventDefault();e.dataTransfer.dropEffect='move';}}}
      onDragEnd={()=>{dragId.current=null;}} onDrop={e=>{
       e.preventDefault();const id=dragId.current;dragId.current=null;
       if(id===null||busy)return;const from=pages.findIndex(item=>item.id===id),to=visibleWindow*12+i;
       if(from>=0&&from!==to)changePages(movePacketPage(pages,from,to));
      }} title={'Source '+p.source+', '+p.turns*90+' degrees additional rotation'}>
      <Thumbnail doc={doc} source={p.source} turns={p.turns}/><strong>{visibleWindow*12+i+1}</strong><small>Source {p.source}{p.turns?' · +'+p.turns*90+'°':''}</small>
     </button>)}</div>
    <div className="ss-pdf-controls">
     <span>Selected output sheet {activeIndex+1}</span>
     <button type="button" disabled={activeIndex<=0} onClick={()=>moveTo(activeIndex-1)}>Move earlier</button>
     <button type="button" disabled={activeIndex>=pages.length-1} onClick={()=>moveTo(activeIndex+1)}>Move later</button>
     <label>Move to <input type="number" min={1} max={pages.length} value={destination||''} onChange={e=>setDestination(e.target.valueAsNumber||0)}/></label>
     <button type="button" disabled={!Number.isInteger(destination)||destination<1||destination>pages.length} onClick={()=>moveTo(destination-1)}>Move</button>
    </div>
    <div className="ss-pdf-controls">
     <button type="button" onClick={()=>perform('left',true)}>Rotate left</button><button type="button" onClick={()=>perform('right',true)}>Rotate right</button>
     <button type="button" onClick={()=>perform('duplicate',true)}>Duplicate</button>
     <button type="button" disabled={pages.length===1} onClick={()=>perform('delete',true)}>Delete</button>
    </div>
    <label>Batch positions (current output order) <input value={range} onChange={e=>setRange(e.target.value)} placeholder="all or 1-5, 12"/></label>
    <div className="ss-pdf-controls">
     <button type="button" onClick={()=>perform('left')}>Batch rotate left</button><button type="button" onClick={()=>perform('right')}>Batch rotate right</button>
     <button type="button" onClick={()=>perform('duplicate')}>Batch duplicate</button><button type="button" onClick={()=>perform('delete')}>Batch delete</button>
    </div>
   </>}
  </fieldset>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>2. Supplier logo / branding</legend>
   <p>Drag a rectangle on a source sheet to cover the same proportional area of every output sheet before rotation or cropping. It does not remove underlying objects. Check each source format.</p>
   <div className="ss-pdf-controls">
    <button type="button" disabled={!preset.mask} onClick={()=>{changePreset({mask:null});setLogo(null);}}>Clear cover</button>
    <label><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)}/> Preview cover</label>
   </div>
   <label>Replacement logo (optional PNG/JPEG) <input type="file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" onChange={e=>{setLogo(e.target.files?.[0]??null);setConfirmed(false);}}/></label>
   {logo&&<button type="button" onClick={()=>{setLogo(null);setConfirmed(false);}}>Remove replacement image</button>}
   {doc&&active&&<div className="ss-pdf-preview">
    <p>Source page {active.source} · original orientation</p>
    {!ready&&<p role="status">Rendering source preview…</p>}
    <div className="ss-pdf-sheet ss-pdf-selectable" style={{display:ready?'inline-block':'none'}}
     onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={()=>{start.current=null;changePreset({mask:null});}}>
     <canvas ref={canvas} aria-label={'Source page '+active.source}/>
     {preset.mask&&<div className={'ss-pdf-region'+(preview?' ss-pdf-region-clean':'')}
      style={{left:preset.mask.x*100+'%',top:preset.mask.y*100+'%',width:preset.mask.width*100+'%',height:preset.mask.height*100+'%',background:preview?'white':undefined}}>
      {preview&&logoUrl&&<img src={logoUrl} alt="Replacement logo preview"/>}
     </div>}
    </div>
   </div>}
  </fieldset>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>3. Crop, stamps and sheet numbers</legend>
   <p>Crop percentages are applied in the final rotated orientation. Crop only hides content and can alter visible print dimensions; it is not redaction. Stamps are labels, not digital signatures or recorded approvals.</p>
   <div className="ss-packet-fields">{(['top','right','bottom','left'] as const).map(side=>
    <label key={side}>{side} crop % <input type="number" min={0} max={45} step={0.5} value={Number.isFinite(preset.crop[side])?preset.crop[side]:''}
     onChange={e=>changePreset({crop:{...preset.crop,[side]:e.target.valueAsNumber} as CropMargins})}/></label>)}</div>
   <label>Quick stamp <select value={STAMPS.includes(preset.stamp)?preset.stamp:'custom'} onChange={e=>{if(e.target.value!=='custom')changePreset({stamp:e.target.value});else changePreset({stamp:'CUSTOM STAMP'});}}>
    {STAMPS.map(s=><option value={s} key={s}>{s||'None'}</option>)}<option value="custom">Custom</option></select></label>
   <label>Stamp text <input maxLength={100} value={preset.stamp} onChange={e=>changePreset({stamp:e.target.value})}/></label>
   <div className="ss-pdf-controls">
    <label>Position <select value={preset.stampPosition} onChange={e=>changePreset({stampPosition:e.target.value as StampPosition})}>
     {POSITION.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
    <label>Opacity <input type="range" min={0.1} max={1} step={0.05} value={preset.stampOpacity} onChange={e=>changePreset({stampOpacity:e.target.valueAsNumber})}/>{Math.round(preset.stampOpacity*100)}%</label>
   </div>
   <label><input type="checkbox" checked={preset.numberPages} onChange={e=>changePreset({numberPages:e.target.checked})}/> Number drawing sheets (cover excluded)</label>
   {preset.numberPages&&<label>Start at <input type="number" min={1} max={99999} value={Number.isFinite(preset.numberStart)?preset.numberStart:''} onChange={e=>changePreset({numberStart:e.target.valueAsNumber})}/></label>}
  </fieldset>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>4. Optional cover sheet</legend>
   <label><input type="checkbox" checked={preset.cover} onChange={e=>changePreset({cover:e.target.checked})}/> Include a SalesShop-formatted cover</label>
   {preset.cover&&<>
    <label>Heading <input maxLength={100} value={preset.coverHeading} onChange={e=>changePreset({coverHeading:e.target.value})}/></label>
    <label>Project <input maxLength={150} value={project} onChange={e=>{setProject(e.target.value);setConfirmed(false);}}/></label>
    <label>Revision <input maxLength={80} value={revision} onChange={e=>{setRevision(e.target.value);setConfirmed(false);}}/></label>
    <label>Prepared by <input maxLength={120} value={preparedBy} onChange={e=>{setPreparedBy(e.target.value);setConfirmed(false);}}/></label>
   </>}
  </fieldset>
  <fieldset disabled={busy} className="ss-pdf-fieldset">
   <legend>5. Reusable settings & export</legend>
   <p>Export or import a supplier preset. It contains only settings and selection coordinates, not the PDF, replacement image, page order or project information. Text fields use printable ASCII for built-in PDF fonts.</p>
   <label>Preset name <input maxLength={80} value={preset.name} onChange={e=>changePreset({name:e.target.value})}/></label>
   <div className="ss-pdf-controls"><button type="button" disabled={!!configError} onClick={savePreset}>Export preset JSON</button>
    <label>Import preset <input type="file" accept=".json,application/json" onChange={e=>{const input=e.currentTarget;void loadPreset(input.files?.[0]??null);input.value='';}}/></label>
    <button type="button" onClick={()=>{setPreset(DEFAULT_PRESET);setConfirmed(false);setLogo(null);}}>Reset settings</button>
   </div>
   {configError&&<p role="alert" className="ss-pdf-warning">{configError}</p>}
   <label className="ss-pdf-check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>
    I reviewed the page order, logo placement, crop, stamp and numbering settings and am authorized to make these changes.</label>
   <p>Export uses compact PDF object streams; file size may increase or decrease. Vector drawings stay vector, but document-level bookmarks, forms, attachments and signatures may not be preserved.</p>
   <button type="button" className="ss-pdf-export" disabled={!canExport} onClick={()=>void run()}>Export prepared packet</button>
  </fieldset>
  {busy&&<div role="status" className="ss-pdf-controls"><progress max={progress.total||1} value={progress.done}/>
   <span>{progress.total?progress.done+' / '+progress.total+' sheets':'Opening PDF…'}</span>
   <button type="button" onClick={()=>{abort.current?.abort();setStatus('Cancellation requested; no download will start.');}}>Cancel</button></div>}
  {error&&<p role="alert" className="ss-pdf-warning">{error}</p>}{status&&<p role="status">{status}</p>}
 </section>;
}
