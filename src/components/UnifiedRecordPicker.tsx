import {useId,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import '../record-unified-picker.css';
import {useDismissiblePopover} from './useDismissibleDetails';
import {recordNameKey} from '../services/recordNameKey';
import {taskAssociationPopoverPlacement} from '../services/taskAssociationPopover';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';

export interface RecordPickerOption{id:string;name:string;detail?:string;}
/** Search existing links and create from the same field, like Quote material selection. */
export function UnifiedRecordPicker({kind,items,onLink,onCreate,
  createLabel,triggerLabel,helper,disabled,extra,presentation='inline'}:{
 kind:string;items:readonly RecordPickerOption[];
 onLink:(id:string)=>void|Promise<void>;
 onCreate?:(name:string)=>void|Promise<void>;
 createLabel?:string;triggerLabel?:string;helper?:string;disabled?:boolean;extra?:ReactNode;
 presentation?:'inline'|'popover';
}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),
  [saving,setSaving]=useState(false),[error,setError]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const rootRef=useRef<HTMLDivElement>(null);
 const triggerRef=useRef<HTMLButtonElement>(null);
 const pendingRef=useRef(false);
 const panelRef=useRef<HTMLDivElement>(null);
 const panelId=useId();
 const floating=presentation==='popover';
 useDismissiblePopover(rootRef,open,()=>{if(!pendingRef.current){setOpen(false);setQuery('');setError('');}},'.ss-unified-picker-trigger');
 useLayoutEffect(()=>{
  if(!open)return;
  const panel=panelRef.current,anchor=triggerRef.current;
  if(!floating||!panel||!anchor){inputRef.current?.focus();return;}

  // Keep the picker in its original form's DOM/focus order while the browser
  // elevates it out of scrolling or clipping sheet containers.
  const viewport=window.visualViewport;
  const position=()=>{
   const bounds={
    width:viewport?.width??window.innerWidth,height:viewport?.height??window.innerHeight,
    offsetLeft:viewport?.offsetLeft,offsetTop:viewport?.offsetTop,
   };
   const rect=anchor.getBoundingClientRect();
   const size=taskAssociationPopoverPlacement(rect,bounds,undefined,'end');
   const above=size.top<rect.top;
   panel.style.width=size.width+'px';
   panel.style.left=size.left+'px';
   panel.style.maxHeight=size.maxHeight+'px';
   panel.style.top=above?'auto':size.top+'px';
   panel.style.bottom=above?(window.innerHeight-rect.top+6)+'px':'auto';
  };
  position();
  panel.showPopover?.();
  inputRef.current?.focus({preventScroll:true});
  window.addEventListener('scroll',position,true);
  window.addEventListener('resize',position);
  viewport?.addEventListener('resize',position);
  viewport?.addEventListener('scroll',position);
  return ()=>{
   window.removeEventListener('scroll',position,true);
   window.removeEventListener('resize',position);
   viewport?.removeEventListener('resize',position);
   viewport?.removeEventListener('scroll',position);
  };
 },[floating,open]);
 const needle=recordNameKey(query);
 const matching=items.filter(item=>recordNameKey([item.name,item.detail??''].join(' '))
  .includes(needle));
 const matches=matching.slice(0,12);
 const exactMatch=items.find(item=>recordNameKey(item.name)===needle);
 const exact=Boolean(exactMatch);
 const run=async(action:()=>void|Promise<void>)=>{
  // React state updates can be batched: an immediate ref guard prevents
  // duplicate cloud records when Enter and click happen in the same frame.
  if(pendingRef.current||disabled)return;
  pendingRef.current=true;
  setSaving(true);setError('');
  try{
   await action();
   // Some create actions open a new editor/dialog. Never steal its focus
   // back to the picker after the async action finishes.
   const stillInside=Boolean(rootRef.current?.contains(document.activeElement));
   setOpen(false);setQuery('');
   if(stillInside)window.requestAnimationFrame(()=>{
    const trigger=triggerRef.current;
    // React has re-enabled the trigger by now. Leave focus alone if a
    // newly opened Task/Quote editor claimed it in the meantime.
    const focused=document.activeElement;
    if(!trigger?.isConnected||trigger.disabled)return;
    if(focused!==document.body&&!rootRef.current?.contains(focused))return;
    trigger.focus({preventScroll:true});
   });
  }catch(e){setError(e instanceof Error?e.message:'Unable to update the record.');}
  finally{pendingRef.current=false;setSaving(false);}
 };
 return <div className="ss-unified-record-picker" ref={rootRef} data-ss-popover-open={open?"true":"false"}>
  <button type="button" ref={triggerRef}
   className="connections-record-add ss-unified-picker-trigger"
   disabled={disabled||saving} aria-expanded={open} aria-controls={open?panelId:undefined}
   onPointerDown={floating&&!open?preserveTextFocusOnPointerDown:undefined}
   onClick={()=>{setOpen(prev=>!prev);setError('');setQuery('');}}>
   {saving?'Saving…':open&&!floating?'Cancel':triggerLabel??'+ Add '+kind}
  </button>
  {open&&<div className={'ss-unified-picker-panel'+(floating?' ss-unified-picker-floating':'')} role="group"
    id={panelId} ref={panelRef} popover={floating?'manual':undefined}
    onPointerDown={event=>{
     if(floating&&document.activeElement===inputRef.current&&
      event.target instanceof Element&&event.target.closest('button'))preserveTextFocusOnPointerDown(event);
    }}
    aria-busy={saving} aria-label={'Add '+kind}>
   <input ref={inputRef} type="search" value={query} maxLength={180}
     placeholder={floating?'Search or type a name…':'Search '+kind.toLowerCase()+' or enter a new name…'}
     aria-label={'Search or create '+kind} disabled={saving}
     onChange={e=>{setQuery(e.target.value);setError('');}}
     onKeyDown={e=>{
       if(e.key==='Enter'){
         // Never submit the parent Activity/Deal form from a relationship picker.
         // Keyboard selection is unambiguous only for an exact or sole match;
         // creating a new name requires no existing matching records.
         e.preventDefault();e.stopPropagation();
         if(saving||!needle)return;
         const one=exactMatch??(matches.length===1?matches[0]:null);
         if(one){void run(()=>onLink(one.id));return;}
         if(!matches.length&&onCreate&&needle){void run(()=>onCreate(query.trim()));}
         return;
       }
       if(e.key==='Escape'){
         e.preventDefault();e.stopPropagation();
         if(!saving){setOpen(false);setQuery('');triggerRef.current?.focus({preventScroll:true});}
       }
     }}/>
   {extra}
   <div className="ss-unified-picker-results">
    <small>{needle?'Matching existing records':'Existing records'}</small>
    {matches.map(option=><button type="button" key={option.id}
      disabled={saving} onClick={()=>void run(()=>onLink(option.id))}>
      <strong>{option.name}</strong>{option.detail&&<span>{option.detail}</span>}
    </button>)}
    {!matches.length&&<p className="connections-record-helper">No existing matches.</p>}
    {matching.length>matches.length&&<small className="ss-unified-picker-limit">
     Showing {matches.length} of {matching.length}. Keep typing to narrow results.
    </small>}
   </div>
   {onCreate&&<button type="button" className="ss-unified-picker-create"
     disabled={saving||!needle||exact}
     title={exact?'An existing record already has this name. Select it above.':undefined}
     onClick={()=>void run(()=>onCreate(query.trim()))}>
     + Create New {createLabel??kind}{needle?' · '+query.trim():''}
   </button>}
   {helper&&<small className="ss-unified-picker-help">{helper}</small>}
   {error&&<p role="alert" className="ss-unified-picker-error">{error}</p>}
  </div>}
 </div>;
}
