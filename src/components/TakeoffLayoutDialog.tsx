import {useState} from 'react';
import {createPortal} from 'react-dom';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import type {QuoteTakeoffLayout} from '../types/quote';
import {validLayoutQuantity} from '../services/quoteTakeoffHierarchy';

export type LayoutDialogMode={kind:'new'}|{kind:'area'|'quantity';layout:QuoteTakeoffLayout};
export function TakeoffLayoutDialog({mode,onClose,onSave}:{
 mode:LayoutDialogMode;onClose:()=>void;
 onSave:(layout:QuoteTakeoffLayout,areaName:string)=>string|undefined;
}){
 const ref=useDismissibleLayer<HTMLDivElement>(true,onClose);
 const [name,setName]=useState(mode.kind==='new'?'':mode.layout.name);
 const [quantity,setQuantity]=useState(String(mode.kind==='new'?1:mode.layout.quantity));
 const [areaName,setAreaName]=useState('');
 const [error,setError]=useState('');
 const [confirm,setConfirm]=useState(false);
 const heading=mode.kind==='new'?'New layout':mode.kind==='area'?'Add Area to layout':'Change layout quantity';
 return createPortal(<div className="cad-lite-import-backdrop" onPointerDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div ref={ref} className="cad-lite-import-dialog ss-takeoff-layout-dialog" role="dialog" aria-modal="true" aria-label={heading}>
   <header><div><small>TAKEOFFS · LAYOUT</small><h2>{heading}</h2></div>
    <button type="button" className="cad-lite-import-close" onClick={onClose} aria-label="Close layout editor">×</button></header>
   <form onSubmit={event=>{
    event.preventDefault();
    const count=Number(quantity);
    if(!name.trim()||!validLayoutQuantity(count)||(mode.kind!=='quantity'&&!areaName.trim())){setError('Enter a layout name, 1–1,000 units and an Area name when required.');return;}
    const layout={id:mode.kind==='new'?'layout_'+crypto.randomUUID():mode.layout.id,name:name.trim(),quantity:count};
    const failure=onSave(layout,areaName.trim());
    if(failure)setError(failure);else onClose();
   }}>
    <div className="cad-lite-import-body">
     <label>Layout name<input autoFocus={mode.kind==='new'} required value={name} maxLength={150} readOnly={mode.kind!=='new'}
      onChange={e=>{setName(e.target.value);setError('');}}/></label>
     {mode.kind!=='area'&&<label>Layout quantity (units)<input autoFocus={mode.kind==='quantity'} type="number" min={1} max={1000} step={1} required
      value={quantity} onChange={e=>{setQuantity(e.target.value);setConfirm(false);setError('');}}/></label>}
     {mode.kind!=='quantity'&&<label>{mode.kind==='new'?'First Area name':'Area name'}<input autoFocus={mode.kind==='area'} required maxLength={150}
      value={areaName} onChange={e=>{setAreaName(e.target.value);setError('');}} placeholder="Kitchen"/></label>}
     {mode.kind==='quantity'?<div className="cad-lite-import-warning">
      <p>Rescales countertop pieces, takeoff sinks, their linked charges and live-linked measurements in every Area of this layout. Fixed charges, unlinked quantities and slab overrides do not change. Review those separately.</p>
      <label className="cad-lite-import-match"><input type="checkbox" checked={confirm} onChange={e=>setConfirm(e.target.checked)}/> I will review unlinked quantities and charges.</label>
     </div>:<p>New pieces and sinks default to the layout's repeat count. Takeoff row quantities represent the total for the job, not a second multiplier.</p>}
     {error&&<p role="alert" className="cad-lite-import-error">{error}</p>}
    </div>
    <footer><button type="button" onClick={onClose}>Cancel</button>
     <button type="submit" className="cad-lite-import-primary" disabled={mode.kind==='quantity'&&!confirm}>
      {mode.kind==='quantity'?'Apply quantity':mode.kind==='new'?'Create layout':'Add Area'}</button></footer>
   </form>
  </div>
 </div>,document.body);
}
