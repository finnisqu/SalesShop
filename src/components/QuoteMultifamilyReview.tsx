import {useState} from 'react';
import {createPortal} from 'react-dom';
import {quoteTotal,type Quote,QuoteLayoutOccurrence,QuoteTakeoffLayout} from '../types/quote';
import {useQuoteStore} from '../store/quoteStore';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {multifamilyBillingNeedsRefresh,planMultifamilyBilling,savedMultifamilyBilling} from '../services/quoteMultifamilyBilling';
import {multifamilyRollup,type MultifamilyTotals} from '../services/quoteMultifamilyRollup';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import './quote-pricing-scenarios.css';

const count=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const sf=new Intl.NumberFormat('en-US',{maximumFractionDigits:4});
const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});

export function LayoutOccurrenceDialog({layout,onClose,onSave}:{
 layout:QuoteTakeoffLayout;onClose:()=>void;
 onSave:(rows:readonly QuoteLayoutOccurrence[],variant:string)=>string|undefined;
}){
 const ref=useDismissibleLayer<HTMLDivElement>(true,onClose);
 const [rows,setRows]=useState(()=> (layout.occurrences??[]).map(row=>({...row,key:crypto.randomUUID(),units:String(row.units)})));
 const [variant,setVariant]=useState(layout.variant??'');
 const [error,setError]=useState('');
 const total=rows.reduce((sum,row)=>sum+Number(row.units),0);
 const patch=(key:string,value:Partial<Pick<typeof rows[number],'building'|'floor'|'units'>>)=>{
  setRows(current=>current.map(row=>row.key===key?{...row,...value}:row));
  setError('');
 };
 return createPortal(<div className="cad-lite-import-backdrop" onPointerDown={event=>{if(event.target===event.currentTarget)onClose();}}>
  <div ref={ref} className="cad-lite-import-dialog ss-takeoff-layout-dialog" role="dialog" aria-modal="true" aria-label="Building and floor assignments">
   <header><div><small>{layout.name}</small><h2>Building and floor assignments</h2></div>
    <button type="button" className="cad-lite-import-close" onClick={onClose} aria-label="Close assignments">×</button></header>
   <form onSubmit={event=>{
    event.preventDefault();
    const failure=onSave(rows.map(({building,floor,units})=>({building,floor,units:Number(units)})),variant);
    if(failure)setError(failure);else onClose();
   }}>
    <div className="cad-lite-import-body">
     <label>Layout variant<input value={variant} maxLength={100} onChange={event=>setVariant(event.target.value)}/></label>
     {rows.map((row,index)=><fieldset key={row.key}>
      <legend>Assignment {index+1}</legend>
      <label>Building<input required maxLength={100} value={row.building} onChange={event=>patch(row.key,{building:event.target.value})}/></label>
      <label>Floor<input required maxLength={100} value={row.floor} onChange={event=>patch(row.key,{floor:event.target.value})}/></label>
      <label>Units<input required type="number" min="1" max="1000" step="1" value={row.units} onChange={event=>patch(row.key,{units:event.target.value})}/></label>
      <button type="button" onClick={()=>{setRows(current=>current.filter(item=>item.key!==row.key));setError('');}}>Remove assignment {index+1}</button>
     </fieldset>)}
     <button type="button" disabled={rows.length>=1000} onClick={()=>setRows(current=>[
      ...current,{key:crypto.randomUUID(),building:'',floor:'',units:current.length?'1':String(layout.quantity)},
     ])}>Add building and floor</button>
     <p role="status">{rows.length?`${total} assigned units · current layout total ${layout.quantity}`:
      `No locations assigned. The layout keeps its ${layout.quantity} units.`}</p>
     {rows.length>0&&total!==layout.quantity&&<p>Saving also updates layout units and the takeoff quantities that follow them.</p>}
     {error&&<p role="alert" className="cad-lite-import-error">{error}</p>}
    </div>
    <footer><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="cad-lite-import-primary">Save assignments</button></footer>
   </form>
  </div>
 </div>,document.body);
}

function TotalsCells({totals}:{totals:MultifamilyTotals}){
 return <><td>{count.format(totals.units)}</td><td>{sf.format(totals.measuredSf)}</td>
  <td>{count.format(totals.kitchenSinks)}</td><td>{count.format(totals.vanitySinks)}</td><td>{money.format(totals.selling)}</td></>;
}

export function QuoteMultifamilyReview({quote}:{quote:Quote}){
 const saved=savedMultifamilyBilling(quote);
 const needsRefresh=multifamilyBillingNeedsRefresh(quote);
 const [open,setOpen]=useState(()=>needsRefresh);
 const [roundUnitSf,setRoundUnitSf]=useState(saved?.roundUnitSf??false);
 const [roundUnitDollars,setRoundUnitDollars]=useState(saved?.roundUnitDollars??false);
 const [message,setMessage]=useState('');
 if(!saved&&!quote.sections.some(area=>area.scope?.takeoffLayout))return null;
 const settings={roundUnitSf,roundUnitDollars};
 const editable=quoteIsCommerciallyEditable(quote)&&quote.documentType!=='pricing-schedule';
 const overview=open?multifamilyRollup(quote,settings):undefined;
 const preview=open&&editable?planMultifamilyBilling(quote,settings,id=>'billing-preview-'+id):undefined;
 const apply=(useOriginal:boolean)=>{
  const success=useQuoteStore.getState().saveMultifamilyBilling(quote.id,useOriginal?null:settings,quote);
  setMessage(success?'Billing updated. Review the new customer preview before issuing.':'The draft changed or could not be edited. Check the current preview.');
 };
 return <details className="qsr-panel" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>Multifamily rollup</summary>
  {overview&&<>
   {needsRefresh&&<p className="qsr-warning" role="status">The layout billing inputs changed. Reapply billing or use original amounts before issue.</p>}
   <p>Floor selling amounts allocate saved repeat charges by unit count. Per-job work and charges without a layout link remain unassigned.</p>
   <div className="qsr-table-scroll"><table>
    <thead><tr><th scope="col">Building and floor</th><th scope="col">Units</th><th scope="col">Measured SF</th>
     <th scope="col">Kitchen sinks</th><th scope="col">Vanity sinks</th><th scope="col">Selling</th></tr></thead>
    <tbody>{overview.buildings.flatMap(building=>[
     <tr key={JSON.stringify([building.name])}><th scope="row">{building.name} total</th><TotalsCells totals={building}/></tr>,
     ...building.floors.map(floor=><tr key={JSON.stringify([building.name,floor.name])}>
      <th scope="row">{building.name} · {floor.name}
       <div>{floor.layouts.map((layout,index)=><small key={layout.id}>{index>0?' · ':''}{layout.label} × {layout.units}</small>)}</div>
      </th><TotalsCells totals={floor}/>
     </tr>),
    ])}
    <tr><th scope="row">Unassigned layout work</th><TotalsCells totals={overview.unassigned}/></tr>
    <tr><th scope="row">All layout work</th><TotalsCells totals={overview.layoutTotals}/></tr>
    </tbody>
   </table></div>
   <p>Quote selling outside layouts {money.format(overview.outsideLayoutSelling)}</p>
   {editable&&<div className="qqt-layout-actions">
    <label><input type="checkbox" checked={roundUnitSf} onChange={event=>setRoundUnitSf(event.target.checked)}/> Round each unit’s billed countertop SF up</label>
    <label><input type="checkbox" checked={roundUnitDollars} onChange={event=>setRoundUnitDollars(event.target.checked)}/> Round each unit’s price up to a whole dollar</label>
   </div>}
   <div className="qsr-table-scroll"><table>
    <thead><tr><th scope="col">Layout</th><th scope="col">Assigned units</th><th scope="col">Measured SF per unit</th>
     <th scope="col">Selling per unit</th><th scope="col">Layout preview</th></tr></thead>
    <tbody>{overview.layouts.map(layout=><tr key={layout.id}>
     <th scope="row">{layout.name}{layout.variant?' · '+layout.variant:''}
      {!layout.valid||layout.ambiguous?<small> · Check takeoff assignments</small>:null}</th>
     <td>{layout.placedUnits} / {layout.units}</td><td>{sf.format(layout.measuredSfPerUnit)}</td>
     <td>{money.format(layout.sellingPerUnit)}</td><td>{money.format(layout.unitRoundedSelling)}</td>
    </tr>)}</tbody>
   </table></div>
   <p>Saved quote total <strong>{money.format(quoteTotal(quote))}</strong>{saved?' · Per-unit billing applied':''}</p>
   {editable&&<>
    {preview?.quote?<p>Proposed total <strong>{money.format(quoteTotal(preview.quote))}</strong>. Recorded tax amounts and quote rounding rules still apply.</p>:
     <p>{preview?.error}</p>}
    <div className="qqt-layout-actions">
     <button type="button" disabled={!preview?.quote} onClick={()=>apply(false)}>{saved?'Reapply billing':'Apply per-unit billing'}</button>
     {saved&&<button type="button" onClick={()=>apply(true)}>Use original amounts</button>}
    </div>
   </>}
   {message&&<p role="status">{message}</p>}
  </>}
 </details>;
}
