import {useState} from 'react';
import type {Quote,QuoteSection} from '../types/quote';
import {useQuoteStore} from '../store/quoteStore';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
export function QuoteAreaFabricationDefaults({quote,section,selectedIds=[]}:{quote:Quote;section:QuoteSection;selectedIds?:string[]}){
 const [height,setHeight]=useState(String(section.scope?.takeoffDefaultSplashHeightIn??4));
 const [edge,setEdge]=useState(section.scope?.takeoffDefaultEdgeProfile??'Flat');
 const editable=quoteIsCommerciallyEditable(quote);
 const valid=height.trim()!==''&&Number.isFinite(Number(height))&&Number(height)>=0&&Number(height)<=120&&!!edge.trim();
 const apply=(ids?:string[])=>{
  if(!editable||!valid)return;
  if(ids?.length&&!window.confirm('Apply these defaults to '+ids.length+' piece(s)? Their default splash heights and profile will change; independent edge heights remain. Undo is available.'))return;
  useQuoteStore.getState().setAreaFabricationDefaults(quote.id,section.id,{splashHeightIn:Number(height),edgeProfile:edge.trim()},ids);
 };
 const pieces=section.scope?.takeoffPieces??[];
 return <div className="qqt-area-defaults">
  <strong>Fabrication defaults</strong>
  <small>New pieces inherit these values. Existing pieces change only when explicitly applied.</small>
  <div className="qqt-two">
   <label>Default splash height (in)<input type="number" min="0" max="120" step=".001" value={height} disabled={!editable} onChange={e=>setHeight(e.target.value)}/></label>
   <label>Default edge profile<input value={edge} maxLength={100} disabled={!editable} onChange={e=>setEdge(e.target.value)}/></label>
  </div>
  <div className="qqt-sheet-option-buttons">
   <button type="button" disabled={!editable||!valid} onClick={()=>apply()}>Set defaults</button>
   <button type="button" disabled={!editable||!valid||!pieces.length} onClick={()=>apply(pieces.map(p=>p.id))}>Apply to all pieces</button>
   {!!selectedIds.length&&<button type="button" disabled={!editable||!valid} onClick={()=>apply(selectedIds)}>Apply to selected ({selectedIds.length})</button>}
  </div>
 </div>;
}
