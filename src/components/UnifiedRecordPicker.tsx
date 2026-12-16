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
  createLabel,triggerLabel,helper,disabled,extra,presentation='inline',field}:{
 kind:string;items:readonly RecordPickerOption[];
 onLink:(id:string)=>void|Promise<void>;
 onCreate?:(name:string)=>void|Promise<void>;
 createLabel?:string;triggerLabel?:string;helper?:string;disabled?:boolean;extra?:ReactNode;
 presentation?:'inline'|'popover';
 field?:{label:string;selected?:string;onClear:()=>void};
}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState(''),
  [saving,setSaving]=useState(false),[error,setError]=useState('');
 const inputRef=useRef<HTMLInputElement>(null);
 const rootRef=useRef<HTMLDivElement>(null);
 const triggerRef=useRef<HTMLButtonElement>(null);
 const fieldRef=useRef<HTMLDivElement>(null);
 const pendingRef=useRef(false);
 const panelRef=useRef<HTMLDivElement>(null);
 const panelId=useId();
 const direct=Boolean(field);
 const floating=direct||presentation==='popover';
 const openField=()=>{if(!disabled&&!saving&&!open){setOpen(true);setError('');setQuery('');}};
 useDismissiblePopover(rootRef,open,()=>{if(!pendingRef.current){setOpen(false);setQuery('');setError('');}},direct?'.ss-unified-picker-search-field':'.ss-unified-picker-trigger');
 useLayoutEffect(()=>{
  if(!open)return;
  const panel=panelRef.current,anchor=fieldRef.current??triggerRef.current;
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
    const trigger=direct?rootRef.current?.querySelector<HTMLButtonElement>('.ss-unified-picker-pencil')??inputRef.current:triggerRef.current;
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
 const search=<input ref={inputRef} type="search" value={field&&!open?field.selected??'':query} maxLength={180}
    className={direct?'ss-unified-picker-search-field':undefined}
    placeholder={direct?'Search or create '+kind.toLowerCase()+'…':
      floating?'Search or type a name…':'Search '+kind.toLowerCase()+' or enter a new name…'}
    aria-label={field?.label??'Search or create '+kind} disabled={saving||(direct&&disabled)}
    aria-expanded={direct?open:undefined} aria-controls={direct&&open?panelId:undefined}
    readOnly={!!field?.selected&&!open} title={field?.selected}
    onFocus={direct&&!field?.selected?openField:undefined}
    onClick={direct?openField:undefined}
    onChange={e=>{setQuery(e.target.value);setError('');}}
    onKeyDown={e=>{
      if(e.key==='Enter'){
        // Never submit the parent Activity/Deal form from a relationship picker.
        e.preventDefault();e.stopPropagation();
        if(direct&&!open){openField();return;}
        if(saving||!needle)return;
        const one=exactMatch??(matches.length===1?matches[0]:null);
        if(one){void run(()=>onLink(one.id));return;}
        if(!matches.length&&onCreate&&needle){void run(()=>onCreate(query.trim()));}
        return;
      }
      if(e.key==='Escape'&&open){
        e.preventDefault();e.stopPropagation();
        if(!saving){setOpen(false);setQuery('');(direct?inputRef.current:triggerRef.current)?.focus({preventScroll:true});}
      }
    }}/>;
 return <div className="ss-unified-record-picker" ref={rootRef} data-ss-popover-open={open?"true":"false"}
  onBlur={direct?event=>{
   if(event.relatedTarget instanceof Node&&!event.currentTarget.contains(event.relatedTarget)&&!pendingRef.current){
    setOpen(false);setQuery('');setError('');
   }
  }:undefined}>
  {field?<div className="ss-unified-picker-field" ref={fieldRef}>
   {search}
   {field.selected&&<button type="button" className="ss-unified-picker-pencil"
    aria-label={'Change '+kind.toLowerCase()} title={'Change '+kind.toLowerCase()} disabled={disabled||saving}
    onPointerDown={preserveTextFocusOnPointerDown}
    onClick={()=>{openField();inputRef.current?.focus({preventScroll:true});}}>
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8"
     strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
     <path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-4-4L5 15z"/>
    </svg>
   </button>}
  </div>:<button type="button" ref={triggerRef}
   className="connections-record-add ss-unified-picker-trigger"
   disabled={disabled||saving} aria-expanded={open} aria-controls={open?panelId:undefined}
   onPointerDown={floating&&!open?preserveTextFocusOnPointerDown:undefined}
   onClick={()=>{setOpen(prev=>!prev);setError('');setQuery('');}}>
   {saving?'Saving…':open&&!floating?'Cancel':triggerLabel??'+ Add '+kind}
  </button>}
  {open&&<div className={'ss-unified-picker-panel'+(floating?' ss-unified-picker-floating':'')} role="group"
    id={panelId} ref={panelRef} popover={floating?'manual':undefined}
    onPointerDown={event=>{
     if(floating&&document.activeElement===inputRef.current&&
      event.target instanceof Element&&event.target.closest('button'))preserveTextFocusOnPointerDown(event);
    }}
    aria-busy={saving} aria-label={'Add '+kind}>
   {!field&&search}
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
   {field?.selected&&<button type="button" className="ss-unified-picker-clear" disabled={saving}
    onClick={()=>void run(()=>field.onClear())}>Leave unassigned</button>}
   {helper&&<small className="ss-unified-picker-help">{helper}</small>}
   {error&&<p role="alert" className="ss-unified-picker-error">{error}</p>}
  </div>}
 </div>;
}
