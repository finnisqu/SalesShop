import {cadTakeoffSeamLabel} from '../services/cadTakeoffSeams';
import {useState} from 'react';
import {createPortal} from 'react-dom';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import {cadLiteGroupSf} from '../services/cadLiteTakeoffImport';
import {countExistingCadAreas} from '../services/quoteTakeoffHierarchy';
import type {CadTakeoffTransfer} from '../services/cadLiteTakeoffBridge';
import type {Quote} from '../types/quote';
import './cad-lite-import.css';

export function CadLiteTransferDialog({transfer,drafts,onClose,onApply}:{
 transfer:CadTakeoffTransfer;drafts:Quote[];onClose:()=>void;
 onApply:(quoteId:string|null,acknowledgeMatches:boolean)=>string|undefined;
}){
 const ref=useDismissibleLayer<HTMLDivElement>(true,onClose);
 const [target,setTarget]=useState('new'),[matchesOk,setMatchesOk]=useState(false),[skipsOk,setSkipsOk]=useState(false);
 const [error,setError]=useState(''),[busy,setBusy]=useState(false);
 const {preview,revision,unsupportedCount}=transfer;
 const groups=preview.groups.filter(g=>!g.blocked),skips=preview.groups.length-groups.length;
 const chosen=drafts.find(q=>q.id===target),matches=chosen?countExistingCadAreas(chosen,groups):0;
 const rows=groups.flatMap(g=>g.rows);
 const blocked=!!unsupportedCount||!groups.length||!!skips&&!skipsOk||!!matches&&!matchesOk||target!=='new'&&!chosen;
 function apply(){
  if(busy||blocked)return;
  setBusy(true);
  try{const failure=onApply(target==='new'?null:target,matchesOk);
   if(failure){setError(failure);setBusy(false);}
  }catch{setError('The import could not be completed. Review your quotes before trying again.');setBusy(false);}
 }
 return createPortal(<div className="cad-lite-import-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div ref={ref} className="cad-lite-import-dialog" role="dialog" aria-modal="true" aria-label="Review CAD Lite drawing">
   <header><div><small>CAD LITE → SALESSHOP</small><h2>Review drawing takeoffs</h2><p>{preview.projectName} · {revision===null?'Working drawing':'R'+revision}</p></div>
    <button className="cad-lite-import-close" type="button" onClick={onClose} aria-label="Close CAD Lite transfer">×</button></header>
   <div className="cad-lite-import-body">
    <label>Destination quote<select value={target} onChange={e=>{setTarget(e.target.value);setMatchesOk(false);setError('');}}>
     <option value="new">Create a new draft quote</option>
     {drafts.map(q=><option key={q.id} value={q.id}>{q.title} · {q.companyName||q.status}</option>)}
    </select></label>
    <div className="cad-lite-import-totals"><span><small>Areas</small><strong>{groups.length}</strong></span><span><small>Piece rows / total qty</small><strong>{rows.length} / {rows.reduce((sum,p)=>sum+p.count,0)}</strong></span><span><small>Gross SF</small><strong>{groups.reduce((sum,g)=>sum+cadLiteGroupSf(g),0).toLocaleString('en-US',{maximumFractionDigits:2})}</strong></span></div>
    {preview.groups.map(g=><section key={g.id} className="cad-lite-import-preview-area">
     <strong>{g.label} · ×{g.layout?.quantity} units</strong>
     {g.blocked?<p className="cad-lite-import-error">{g.blocked}</p>:<div className="cad-lite-import-table-wrap"><table><thead><tr><th>Group</th><th>Piece</th><th>Total qty</th><th>L (in)</th><th>W (in)</th></tr></thead><tbody>
       {g.rows.map((r,i)=><tr key={i}><td>{r.takeoffGroup?.name??'—'}</td><td>{r.name}{r.cadSeams&&<small className="cad-lite-import-seams">{r.cadSeams.seams.map(cadTakeoffSeamLabel).join(' · ')}</small>}</td><td>{r.count}</td><td>{r.lengthIn}</td><td>{r.widthIn}</td></tr>)}</tbody></table></div>}
     {!!g.splashes&&<p>{g.splashes} separate backsplash piece(s) excluded.</p>}
    </section>)}
    {unsupportedCount>0?<p role="alert" className="cad-lite-import-error">{unsupportedCount} unsupported countertop piece(s). Resolve geometry in CAD or measure manually before transferring a quote.</p>:
     skips>0&&<label className="cad-lite-import-match"><input type="checkbox" checked={skipsOk} onChange={e=>setSkipsOk(e.target.checked)}/>I understand {skips} empty Area(s) are not included.</label>}
    {matches>0&&<label className="cad-lite-import-match"><input type="checkbox" checked={matchesOk} onChange={e=>setMatchesOk(e.target.checked)}/> {matches} matching Area name(s) exist. Import as additional Areas.</label>}
    <div className="cad-lite-import-warning">Countertop gross rectangles only. Review overlap, sinks, cutouts, edging, splashes, material and pricing separately. Seams are for reference only and do not add charges or square footage. Layout counts are already included in piece quantities. No drawing file, customer data or pricing is transferred. No quote is sent.</div>
    {error&&<p role="alert" className="cad-lite-import-error">{error}</p>}
   </div>
   <footer><button type="button" onClick={onClose}>Cancel</button><button className="cad-lite-import-primary" type="button" disabled={blocked||busy} onClick={apply}>{target==='new'?'Create draft with takeoffs':'Add Areas to quote'}</button></footer>
  </div>
 </div>,document.body);
}
