import {useEffect,useRef,useState} from 'react';
import type {PDFDocumentProxy} from 'pdfjs-dist';
import {parsePdfPages} from '../services/pdfToolGeometry';

type TextPage={page:number;text:string};
const MAX_CHARS=10_000_000;
export function PdfTextPanel({doc,filename,onPage}:{doc:PDFDocumentProxy;filename:string;onPage:(n:number)=>void}){
 const [range,setRange]=useState('all'),[query,setQuery]=useState('');
 const [pages,setPages]=useState<TextPage[]>([]),[busy,setBusy]=useState(false);
 const [progress,setProgress]=useState({done:0,total:0}),[error,setError]=useState(''),[status,setStatus]=useState('');
 const runRef=useRef<AbortController|null>(null);
 useEffect(()=>()=>runRef.current?.abort(),[]);
 async function run(){
  if(runRef.current)return;
  const ctrl=new AbortController();runRef.current=ctrl;setBusy(true);setError('');setStatus('');setPages([]);
  try{
   const selected=parsePdfPages(range,doc.numPages),result:TextPage[]=[];
   let total=0;setProgress({done:0,total:selected.length});
   for(const n of selected){
    if(ctrl.signal.aborted)return;
    const page=await doc.getPage(n),content=await page.getTextContent();
    if(ctrl.signal.aborted)return;
    const text=content.items.map(item=>'str' in item?item.str+(item.hasEOL?'\n':' '):'').join('').trim();
    total+=text.length;
    if(total>MAX_CHARS)throw Error('Extracted text exceeds the safety limit. Use a smaller page range.');
    result.push({page:n,text});setProgress({done:result.length,total:selected.length});
    if(result.length%8===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
   }
   if(ctrl.signal.aborted)return;
   setPages(result);setStatus('Extracted embedded text from '+result.length+' pages. '+result.filter(p=>!p.text).length+' pages contained no extractable text.');
  }catch(e){if(!ctrl.signal.aborted)setError(e instanceof Error?e.message:String(e));}
  finally{if(runRef.current===ctrl){runRef.current=null;setBusy(false);}}
 }
 function save(){
  const text=pages.map(p=>'--- Page '+p.page+' ---\n'+p.text).join('\n\n');
  const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename.replace(/\.pdf$/i,'')+'-text.txt';document.body.appendChild(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 }
 const term=query.trim().toLowerCase();
 const matches=term?pages.flatMap(p=>{
  const i=p.text.toLowerCase().indexOf(term);return i<0?[]:[{page:p.page,snippet:p.text.slice(Math.max(0,i-55),i+term.length+75)}];
 }):[];
 return <fieldset className="ss-pdf-fieldset">
  <legend>Search & extract text</legend>
  <p>Read embedded text locally. This is not OCR; image-only drawings may return no text, and drawing reading order can differ from the visual layout.</p>
  <label>Pages <input value={range} disabled={busy} onChange={e=>setRange(e.target.value)} placeholder="all or 1-10"/></label>
  <div className="ss-pdf-controls">
   <button type="button" disabled={busy} onClick={()=>void run()}>Read text</button>
   <button type="button" disabled={busy||!pages.length} onClick={save}>Download text file</button>
   {busy&&<><progress max={progress.total||1} value={progress.done}/><button type="button" onClick={()=>{runRef.current?.abort();setStatus('Extraction cancelled.');}}>Cancel</button></>}
  </div>
  {pages.length>0&&<label>Find in extracted pages <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
  {term&&pages.length>0&&<><p>{matches.length} matching pages</p>
   <div className="ss-pdf-text-results">{matches.map(m=><div key={m.page}>
    <button type="button" onClick={()=>onPage(m.page)}>Page {m.page}</button><span>{m.snippet}</span>
   </div>)}</div></>}
  {error&&<p role="alert" className="ss-pdf-warning">{error}</p>}{status&&<p role="status">{status}</p>}
 </fieldset>;
}
