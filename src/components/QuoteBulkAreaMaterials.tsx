import {useState} from 'react';
import {createPortal} from 'react-dom';
import type {Quote,QuoteLineMaterialReference} from '../types/quote';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import {useMobileQuoteSheetFieldReveal} from '../lib/useMobileQuoteSheetFieldReveal';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {isGeneralTakeoffSection} from '../services/quoteCustomerPresentation';
import type {AreaMaterialEdit} from '../services/quoteBulkAreaMaterials';
import {useQuoteStore} from '../store/quoteStore';
import {TakeoffMaterialCatalog} from './TakeoffCatalogPickers';
import './quote-inline-bulk.css';

export function QuoteBulkAreaMaterials({quote,ids,onClose,onApplied}:{
 quote:Quote;ids:string[];onClose:()=>void;onApplied:(count:number)=>void;
}){
 const apply=useQuoteStore(s=>s.bulkEditAreaMaterials);
 const ref=useDismissibleLayer<HTMLElement>(true,onClose);
 useMobileQuoteSheetFieldReveal(ref);
 const [mode,setMode]=useState<AreaMaterialEdit['kind']>('assign');
 const [selection,setSelection]=useState<{label:string;reference?:QuoteLineMaterialReference}>({label:''});
 const [fromAreaId,setFromAreaId]=useState('');
 const [error,setError]=useState('');
 const areas=quote.sections.filter(area=>!isGeneralTakeoffSection(area));
 const targets=areas.filter(area=>ids.includes(area.id));
 const sources=areas.filter(area=>area.scope?.takeoffMaterial?.trim());
 const source=sources.find(area=>area.id===fromAreaId);
 const editable=quoteIsCommerciallyEditable(quote)&&quote.documentType!=='pricing-schedule';
 const valid=editable&&targets.length===ids.length&&targets.length>0&&
  (mode==='clear'||(mode==='copy'?!!source:!!selection.label.trim()));
 const confirm=()=>{
  if(!valid)return;
  const count=apply(quote.id,ids,mode==='clear'?{kind:'clear'}:
   mode==='copy'?{kind:'copy',fromAreaId}:{kind:'assign',...selection});
  if(count===ids.length)onApplied(count);
  else setError('Nothing changed. Recheck the selected Areas and your quote access.');
 };
 return createPortal(<div className="qmb qmb-area-manager-backdrop" onPointerDown={event=>{
   if(event.target===event.currentTarget)onClose();}}>
  <section ref={ref} className="qmb-bulk-area-dialog qmb-bulk-material-dialog" role="dialog" aria-modal="true"
   aria-label="Change material for selected Areas">
   <header><strong>Change material · {targets.length} {targets.length===1?'Area':'Areas'}</strong>
    <button type="button" aria-label="Close bulk material edit" onClick={onClose}>×</button></header>
   <small>{targets.map(area=>area.title||'Untitled Area').join(', ')}</small>
   <label>Material action
    <select data-dialog-initial-focus value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setError('');}}>
     <option value="assign">Choose a material</option>
     <option value="copy" disabled={!sources.length}>Copy from an Area</option>
     <option value="clear">Clear material selection</option>
    </select>
   </label>
   {mode==='assign'&&<TakeoffMaterialCatalog dismissOnClick disabled={!editable} value={selection.label}
    selected={selection.reference} pinned={quote.projectMaterials??[]}
    onTextChange={label=>{setSelection({label});setError('');}}
    onSelect={(reference,label)=>{setSelection({label,reference});setError('');}}/>}
   {mode==='copy'&&<label>Copy material from
    <select value={fromAreaId} onChange={e=>{setFromAreaId(e.target.value);setError('');}}>
     <option value="">Choose an Area</option>
     {sources.map(area=><option key={area.id} value={area.id}>
      {(area.title||'Untitled Area')+' · '+area.scope?.takeoffMaterial}
     </option>)}
    </select>
   </label>}
   <p>{mode==='clear'?'This removes the selected stone from the checked Areas. ':
    mode==='copy'?'This copies the saved material selection, not the source Area’s price. ':''}
    Current selling prices, measurements, sinks and separately entered charges stay unchanged. One Undo reverses the whole change.</p>
   {error&&<p role="alert">{error}</p>}
   <footer><button type="button" onClick={onClose}>Cancel</button>
    <button type="button" className="is-primary" disabled={!valid} onClick={confirm}>
     {mode==='clear'?'Clear selected materials':'Apply material'}
    </button></footer>
  </section>
 </div>,document.body);
}
