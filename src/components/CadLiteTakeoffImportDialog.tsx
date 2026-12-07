import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import type {Quote,QuoteTakeoffPiece} from '../types/quote';
import {CAD_LITE_MAX_FILE_BYTES,cadLiteGroupSf,countMatchingCadLiteRows,previewCadLiteTakeoffs,
 type CadLiteTakeoffPreview,type CadLiteTakeoffGroup} from '../services/cadLiteTakeoffImport';
import {countExistingCadAreas} from '../services/quoteTakeoffHierarchy';
import './cad-lite-import.css';

export function CadLiteTakeoffImportDialog({quote,areaTitle,existing,onClose,onAdd}:{
 quote:Quote;areaTitle?:string;existing:QuoteTakeoffPiece[];onClose:()=>void;
 onAdd:(groups:CadLiteTakeoffGroup[],appendFlat:boolean,acknowledgeMatches:boolean)=>string|undefined;
}){
 const ref=useDismissibleLayer<HTMLDivElement>(true,onClose);
 const readToken=useRef(0),committing=useRef(false);
 useEffect(()=>()=>{readToken.current++;},[]);
 const [preview,setPreview]=useState<CadLiteTakeoffPreview|null>(null);
 const [selection,setSelection]=useState<string[]>([]);
 const [filename,setFilename]=useState(''),[error,setError]=useState('');
 const [loading,setLoading]=useState(false),[acknowledgeMatches,setAcknowledgeMatches]=useState(false);
 const [pasted,setPasted]=useState('');
 const [acknowledgeSkipped,setAcknowledgeSkipped]=useState(false);
 const appendFlat=preview?.source==='takeoffs'&&!!areaTitle;
 const groups=preview?.groups.filter(item=>selection.includes(item.id)&&!item.blocked)??[];
 const rows=groups.flatMap(g=>g.rows);
 const matches=appendFlat?countMatchingCadLiteRows(rows,existing):countExistingCadAreas(quote,groups);
 const unavailable=preview?.groups.filter(g=>g.blocked)??[];
 function clear(){
  setPreview(null);setSelection([]);setAcknowledgeMatches(false);setAcknowledgeSkipped(false);setError('');
 }
 function review(text:string){
  const parsed=previewCadLiteTakeoffs(text);
  setPreview(parsed);
  // A valid project is selected by default; unsupported Areas are visibly
  // excluded rather than partially converted. Confirm intentional selection.
  setSelection(parsed.groups.filter(g=>!g.blocked).map(g=>g.id));
 }
 async function load(file:File){
  const token=++readToken.current;
  clear();setFilename(file.name);setLoading(true);
  try{
   if(file.size>CAD_LITE_MAX_FILE_BYTES)throw new Error('Choose a CAD Lite JSON export under 25 MB.');
   const text=await file.text();
   if(token===readToken.current)review(text);
  }catch(err){
   if(token===readToken.current)setError(err instanceof Error?err.message:'Could not read this file.');
  }finally{if(token===readToken.current)setLoading(false);}
 }
 function loadPaste(){
  readToken.current++;clear();setFilename('Pasted CAD export');setLoading(false);
  try{review(pasted);setPasted('');}
  catch(err){setError(err instanceof Error?err.message:'Could not read this export.');}
 }
 function add(){
  if(committing.current||!groups.length||(matches&&!acknowledgeMatches)||(unavailable.length&&!acknowledgeSkipped))return;
  committing.current=true;
  const failure=onAdd(groups,appendFlat,acknowledgeMatches);
  if(failure){committing.current=false;setError(failure);}else onClose();
 }
 return createPortal(<div className="cad-lite-import-backdrop" onPointerDown={event=>{
  if(event.target===event.currentTarget)onClose();
 }}>
  <div ref={ref} className="cad-lite-import-dialog" role="dialog" aria-modal="true" aria-label="Import CAD Lite takeoffs">
   <header><div><small>CAD LITE → SALESSHOP</small><h2>Import takeoffs</h2><p>{quote.title}{areaTitle?' · '+areaTitle:''}</p></div>
    <button type="button" className="cad-lite-import-close" aria-label="Close CAD Lite import" onClick={onClose}>×</button></header>
   <div className="cad-lite-import-body">
    <p>In CAD Lite, choose <strong>Export → Project JSON</strong>. Choose that file here, or paste a takeoff export.</p>
    <label className="cad-lite-import-file">CAD Lite JSON file<input type="file" accept=".json,application/json" onChange={event=>{
     const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(file)void load(file);
    }}/></label>
    <details><summary>Paste CAD export instead</summary><label>CAD export JSON<textarea value={pasted} onChange={event=>setPasted(event.target.value)} rows={4} maxLength={1024*1024}/></label>
     <button type="button" disabled={!pasted.trim()} onClick={loadPaste}>Review pasted export</button></details>
    {loading&&<p role="status">Reading {filename}…</p>}
    {error&&<p className="cad-lite-import-error" role="alert">{error}</p>}
    {preview&&<>
     <section className="cad-lite-import-source"><small>{filename}</small><strong>{preview.projectName}</strong>
      <div className="cad-lite-import-select-actions"><strong>CAD layouts / areas</strong>
       <button type="button" onClick={()=>{setSelection(preview.groups.filter(g=>!g.blocked).map(g=>g.id));setAcknowledgeMatches(false);}}>Select all supported</button>
       <button type="button" onClick={()=>{setSelection([]);setAcknowledgeMatches(false);}}>Clear</button></div>
      {preview.groups.map(item=><label key={item.id} className="cad-lite-import-area-choice">
       <input type="checkbox" checked={selection.includes(item.id)&&!item.blocked} disabled={!!item.blocked}
        onChange={event=>{setSelection(old=>event.target.checked?[...old,item.id]:old.filter(id=>id!==item.id));setAcknowledgeMatches(false);setError('');}}/>
       <span>{item.label} {item.layout&&<small>×{item.layout.quantity} units</small>}
        <small>{item.blocked?'Not supported: '+item.blocked:item.rows.length+' piece rows · '+cadLiteGroupSf(item).toLocaleString('en-US',{maximumFractionDigits:2})+' SF'}</small></span>
      </label>)}
     </section>
     {unavailable.length>0&&<label className="cad-lite-import-match cad-lite-import-warning"><input type="checkbox" checked={acknowledgeSkipped} onChange={e=>setAcknowledgeSkipped(e.target.checked)}/><span>{unavailable.length} unmeasured or unsupported Area(s) will NOT be imported. I will review them separately before issuing the quote.</span></label>}
     {!!groups.length&&<>
      <div className="cad-lite-import-totals"><span><small>Area(s)</small><strong>{groups.length}</strong></span>
       <span><small>Piece rows / total qty</small><strong>{rows.length} / {rows.reduce((total,row)=>total+row.count,0)}</strong></span>
       <span><small>Gross square feet</small><strong>{groups.reduce((total,g)=>total+cadLiteGroupSf(g),0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong></span></div>
      {groups.map(group=><section key={group.id} className="cad-lite-import-preview-area">
       <strong>{group.label}</strong>
       <div className="cad-lite-import-table-wrap"><table><thead><tr><th>Group</th><th>Piece</th><th>Total qty</th><th>L (in)</th><th>W (in)</th></tr></thead>
        <tbody>{group.rows.map((row,index)=><tr key={index}><td>{row.takeoffGroup?.name??'—'}</td><td>{row.name}</td><td>{row.count}</td><td>{row.lengthIn}</td><td>{row.widthIn}</td></tr>)}</tbody>
       </table></div>
       {group.splashes>0&&<p>{group.splashes} separate CAD splash piece(s) excluded. Add and price them in SalesShop as needed.</p>}
       {group.warnings.map(warning=><p key={warning}>{warning}</p>)}
      </section>)}
      <div className="cad-lite-import-warning">
       <strong>Review before adding</strong>
       <p>Gross rectangular countertop measurements only; overlapping pieces are not merged. No sink, splash, edge, slab, cutout, material or pricing selections are transferred.</p>
       {appendFlat?<p>Flat takeoffs append to {areaTitle}. Existing rates may recalculate from the new measured square footage.</p>:
        <p>Creates new Areas, preserving the Layout, Group and Piece hierarchy. Existing Areas and prices remain unchanged. Piece quantities already include the Layout repeat count.</p>}
       <p>Undo import is available before further edits.</p>
      </div>
      {matches>0&&<label className="cad-lite-import-match"><input type="checkbox" checked={acknowledgeMatches}
       onChange={event=>setAcknowledgeMatches(event.target.checked)}/>{matches} matching {appendFlat?'piece row(s)':'Area name(s)'} already exist. Add them again intentionally.</label>}
     </>}
    </>}
   </div>
   <footer><button type="button" onClick={onClose}>Cancel</button>
    <button className="cad-lite-import-primary" type="button" disabled={loading||!groups.length||!!matches&&!acknowledgeMatches||!!unavailable.length&&!acknowledgeSkipped}
     onClick={add}>{appendFlat?'Add '+rows.length+' piece'+(rows.length===1?'':'s'):groups.length?'Import '+groups.length+' Area'+(groups.length===1?'':'s'):'Import Areas'}</button></footer>
  </div>
 </div>,document.body);
}
