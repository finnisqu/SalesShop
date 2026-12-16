import {useCallback,useEffect,useId,useImperativeHandle,useMemo,useRef,useState,type CSSProperties,type KeyboardEvent,type Ref} from 'react';
import {createPortal} from 'react-dom';
import {taskAssociationKey,type TaskAssociation} from '../store/personalTaskStore';
import {taskAssociationPopoverPlacement} from '../services/taskAssociationPopover';
import {unavailableTaskAssociations,replaceTaskAssociation,
 type AssociationVerifiedTypes} from '../services/taskAssociationIntegrity351f';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';
import '../task-association-popover.css';

const createKinds=[{kind:'deal',label:'Deal'},{kind:'company',label:'Company'},{kind:'person',label:'Person'}] as const;
export type AssociationCreateRequest={kind:typeof createKinds[number]['kind'];name:string};

export interface AssociationPickerControls {focusSearch:()=>void;}
export interface AssociationOption {key:string;linked:TaskAssociation;label:string;}
const labels:Record<TaskAssociation['type'],string>={
 quote:'Quote',project:'Deal',company:'Company',contact:'Person',notebook:'Notebook',
};
const themeKeys=['--ss-theme-card','--ss-theme-base','--ss-theme-ink',
 '--ss-theme-muted','--ss-theme-tint','--ss-theme-border','--ss-theme-accent'];
/** Portal the matching results out of the scrolling task form without moving content. */
export function TaskAssociationsField({options,value,onChange,verifiedTypes={},onCreateRequest,hideTypeFilter=false,controlsRef}:{
 options:AssociationOption[];value:TaskAssociation[];onChange:(items:TaskAssociation[])=>void;
 verifiedTypes?:AssociationVerifiedTypes;hideTypeFilter?:boolean;controlsRef?:Ref<AssociationPickerControls>;
 onCreateRequest?:(request:AssociationCreateRequest)=>void;
}){
 const [search,setSearch]=useState('');
 const [type,setType]=useState<'all'|TaskAssociation['type']>('all');
 const [open,setOpen]=useState(false);
 const [replacingKey,setReplacingKey]=useState<string|null>(null);
 const [activeIndex,setActiveIndex]=useState(0);
 const [choosingKind,setChoosingKind]=useState(false);
 const [placement,setPlacement]=useState<(CSSProperties&{maxHeight:number})|null>(null);
 const searchRef=useRef<HTMLDivElement>(null);
 const inputRef=useRef<HTMLInputElement>(null);
 const skipSearchFocus=useRef(false);
 const popoverRef=useRef<HTMLDivElement>(null);
 const listboxId=useId();
 const selectedKeys=useMemo(()=>new Set(value.map(taskAssociationKey)),[value]);
 const unavailable=unavailableTaskAssociations(value,options,verifiedTypes);
 const unavailableKeys=new Set(unavailable.map(taskAssociationKey));
 const filterType=replacingKey?value.find(link=>taskAssociationKey(link)===replacingKey)?.type??'all':hideTypeFilter?'all':type;
 const matches=useMemo(()=>{
   const words=search.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
   return options.filter(x=>!selectedKeys.has(x.key)&&(filterType==='all'||filterType===x.linked.type)
     &&words.every(word=>x.label.toLocaleLowerCase().includes(word))).slice(0,12);
 },[options,selectedKeys,filterType,search]);
 const allowCreate=Boolean(onCreateRequest&&!replacingKey);
 const chooseKind=allowCreate&&choosingKind;
 const optionCount=chooseKind?createKinds.length:matches.length+Number(allowCreate);
 const currentIndex=Math.min(activeIndex,optionCount-1);
 const close=()=>{setOpen(false);setReplacingKey(null);setChoosingKind(false);};
 const focusSearch=useCallback(()=>{
   skipSearchFocus.current=true;
   inputRef.current?.focus({preventScroll:true});
   skipSearchFocus.current=false;
 },[]);
 useImperativeHandle(controlsRef,()=>({focusSearch}),[focusSearch]);
 const focusAfterClose=useCallback(()=>{
   if(hideTypeFilter)focusSearch();else searchRef.current?.querySelector('select')?.focus();
 },[hideTypeFilter,focusSearch]);
 const beginCreate=()=>{setChoosingKind(true);setActiveIndex(0);};
 const choose=(kind:AssociationCreateRequest['kind'])=>{
   if(!allowCreate)return;
   const name=search.trim();
   close();setSearch('');setActiveIndex(0);
   onCreateRequest?.({kind,name});
 };
 const positionPopover=useCallback(()=>{
   const anchor=searchRef.current;
   if(!anchor)return;
   const rect=anchor.getBoundingClientRect();
   const actualHeight=popoverRef.current?.scrollHeight;
   const visual=window.visualViewport;
   const pos=taskAssociationPopoverPlacement(rect,visual
     ?{width:visual.width,height:visual.height,offsetTop:visual.offsetTop,offsetLeft:visual.offsetLeft}
     :{width:window.innerWidth,height:window.innerHeight},actualHeight);
   const style=getComputedStyle(anchor);
   const colors=Object.fromEntries(themeKeys.map(key=>[key,style.getPropertyValue(key).trim()]));
   setPlacement({...pos,...colors,position:'fixed',zIndex:9500} as CSSProperties&{maxHeight:number});
 },[]);
 useEffect(()=>{
   if(!open){setPlacement(null);return;}
   positionPopover();
   const frame=requestAnimationFrame(positionPopover);
   const outside=(event:PointerEvent)=>{
     const target=event.target as Node;
     if(!searchRef.current?.contains(target)&&!popoverRef.current?.contains(target)){
       setOpen(false);setReplacingKey(null);setChoosingKind(false);
     }
   };
   const onFocus=(event:FocusEvent)=>{
     const target=event.target as Node;
     if(!searchRef.current?.contains(target)&&!popoverRef.current?.contains(target)){
       setOpen(false);setReplacingKey(null);setChoosingKind(false);
     }
   };
   const onEscape=(event:globalThis.KeyboardEvent)=>{
     if(event.key==='Escape'&&open&&!event.defaultPrevented){
       event.stopPropagation();setOpen(false);setReplacingKey(null);setChoosingKind(false);
       if(popoverRef.current?.contains(document.activeElement))
         requestAnimationFrame(focusAfterClose);
     }
   };
   document.addEventListener('pointerdown',outside);
   document.addEventListener('focusin',onFocus);
   document.addEventListener('keydown',onEscape);
   window.addEventListener('resize',positionPopover);
   window.addEventListener('scroll',positionPopover,true);
   window.visualViewport?.addEventListener('resize',positionPopover);
   window.visualViewport?.addEventListener('scroll',positionPopover);
   return ()=>{
     cancelAnimationFrame(frame);
     document.removeEventListener('pointerdown',outside);
     document.removeEventListener('focusin',onFocus);
     document.removeEventListener('keydown',onEscape);
     window.removeEventListener('resize',positionPopover);
     window.removeEventListener('scroll',positionPopover,true);
     window.visualViewport?.removeEventListener('resize',positionPopover);
     window.visualViewport?.removeEventListener('scroll',positionPopover);
   };
 },[open,positionPopover,matches.length,chooseKind,allowCreate,focusAfterClose]);
 const add=(item:AssociationOption)=>{
   if(selectedKeys.has(item.key))return;
   const next={...item.linked,label:item.label};
   onChange(replacingKey?replaceTaskAssociation(value,replacingKey,next):[...value,next]);
   setReplacingKey(null);setSearch('');setActiveIndex(0);setOpen(!hideTypeFilter);
   if(hideTypeFilter)focusAfterClose();else inputRef.current?.focus();
 };
 const replace=(link:TaskAssociation)=>{
   setReplacingKey(taskAssociationKey(link));setChoosingKind(false);
   setType(link.type);setSearch('');setActiveIndex(0);setOpen(true);
   requestAnimationFrame(()=>inputRef.current?.focus());
 };
 const submit=(event:KeyboardEvent<HTMLInputElement>)=>{
   if(event.key==='Escape'&&open){
     event.preventDefault();event.stopPropagation();
     if(chooseKind){setChoosingKind(false);setActiveIndex(0);}else close();
     return;
   }
   if(event.key==='ArrowDown'||event.key==='ArrowUp'){
     event.preventDefault();
     if(!open){setOpen(true);setActiveIndex(0);return;}
     if(optionCount)setActiveIndex((currentIndex+(event.key==='ArrowDown'?1:-1)+optionCount)%optionCount);
   }
   if(event.key==='Enter'&&(open||onCreateRequest)){
     event.preventDefault();event.stopPropagation();
     if(!open){setOpen(true);setActiveIndex(0);return;}
     if(chooseKind){if(createKinds[currentIndex])choose(createKinds[currentIndex].kind);}
     else if(matches[currentIndex])add(matches[currentIndex]);
     else if(allowCreate)beginCreate();
   }
 };
 return <div className="tasks-associations" aria-label="Related records">
   <div className="tasks-associations-header"><strong>Related records</strong>
     <small>Link multiple Companies, People, Deals and Quotes</small></div>
   {unavailable.length>0&&<div className="tasks-associations-unavailable" role="status">
     <span>{unavailable.length} saved {unavailable.length===1?'link is':'links are'} no longer selectable here. The record may have been removed, archived or become inaccessible. Replace or unlink before saving.</span>
     <button type="button" onClick={()=>{onChange(value.filter(link=>!unavailableKeys.has(taskAssociationKey(link))));setReplacingKey(null);}}>
       Unlink {unavailable.length===1?'unavailable record':'unavailable records'}
     </button>
   </div>}
   {value.length>0&&<div className="tasks-association-chips">
     {value.map((link,i)=>{
       const missing=unavailableKeys.has(taskAssociationKey(link));
       return <span className={'tasks-association-chip'+(missing?' is-unavailable':'')} key={taskAssociationKey(link)+i}>
        <b>{labels[link.type]}</b> {link.label?.replace(/^(Quote|Deal|Company|Person|Notebook) · /,'')||link.id}
        {missing&&<>
          <small title="No longer selectable in this workspace">Unavailable</small>
          <button type="button" className="tasks-association-replace"
           onClick={()=>replace(link)} aria-label={'Replace '+(link.label||link.id)}>
           Replace
          </button>
        </>}
        <button type="button" title="Remove association" aria-label={'Remove '+(link.label||link.id)}
          onClick={()=>{onChange(value.filter((_,j)=>j!==i));
           if(replacingKey===taskAssociationKey(link))setReplacingKey(null);}}>×</button>
       </span>;
     })}
   </div>}
   <div className="tasks-associations-search" ref={searchRef} data-association-picker-open={open?'true':undefined}>
     {!hideTypeFilter&&<select value={type} aria-label="Related record type" disabled={Boolean(replacingKey)}
       onChange={e=>{setType(e.target.value as typeof type);setActiveIndex(0);setChoosingKind(false);setOpen(true);}}>
       <option value="all">All types</option>
       {Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
     </select>}
     <input ref={inputRef} type="search" role="combobox" autoComplete="off"
       aria-autocomplete="list" aria-haspopup="listbox" aria-controls={listboxId}
       aria-expanded={open} aria-activedescendant={open&&placement&&optionCount?listboxId+'-item-'+currentIndex:undefined}
       aria-label="Search related records" placeholder={allowCreate?"Find or create a record…":"Search records to link…"}
       maxLength={allowCreate?180:undefined} value={search} onFocus={()=>{if(!skipSearchFocus.current){setOpen(true);setActiveIndex(0);}}}
       onClick={hideTypeFilter&&!open?()=>{setOpen(true);setActiveIndex(0);}:undefined}
       onChange={e=>{setSearch(e.target.value);setActiveIndex(0);setChoosingKind(false);setOpen(true);}}
       onKeyDown={submit}/>
   </div>
   {open&&placement&&createPortal(
     <div ref={popoverRef} id={listboxId} style={placement}
       className="tasks-associations-results tasks-associations-popover"
       role="listbox" aria-label={chooseKind?"Choose a record type":"Matching related records"}>
       {replacingKey&&<p className="tasks-associations-replace-help">Choose an available {labels[filterType==='all'?'project':filterType].toLowerCase()} to replace the unavailable link. Canceling keeps the original.</p>}
       {chooseKind?<><p>Choose a type for {search.trim()?'“'+search.trim()+'”':'the new record'}</p>
        {createKinds.map(({kind,label},i)=><button type="button" role="option" key={kind}
         aria-label={label} aria-selected={currentIndex===i} id={listboxId+'-item-'+i}
         className={currentIndex===i?'is-active':''}
         onPointerDown={preserveTextFocusOnPointerDown}
         onMouseEnter={()=>setActiveIndex(i)} onClick={()=>choose(kind)}>
          <span>New</span><strong>{label}</strong><b aria-hidden="true">+</b>
        </button>)}</>:matches.length?matches.map((x,i)=><button type="button" role="option"
         aria-selected={currentIndex===i} id={listboxId+'-item-'+i}
         className={currentIndex===i?'is-active':''}
         key={x.key} onMouseEnter={()=>setActiveIndex(i)} onClick={()=>add(x)}>
         <span>{labels[x.linked.type]}</span>
         <strong>{x.label.replace(/^(Quote|Deal|Company|Person|Notebook) · /,'')}</strong>
         <b aria-hidden="true">+</b>
       </button>):<p>{search?'No matching unlinked records':'No more records to link'}</p>}
       <div className="tasks-associations-popover-foot">
         {allowCreate&&!chooseKind
          ?<button type="button" role="option" className="tasks-associations-create-new"
           aria-selected={currentIndex===matches.length} id={listboxId+'-item-'+matches.length}
           onPointerDown={preserveTextFocusOnPointerDown}
           onMouseEnter={()=>setActiveIndex(matches.length)} onClick={beginCreate}>
           + Create new{search.trim()?' “'+search.trim()+'”':''}
          </button>
          :<small>{chooseKind?'↑↓ to choose · Enter to continue':
            matches.length?String(matches.length)+' matches · ↑↓ to choose · Enter to link':hideTypeFilter?'Try another name':'Try another name or record type'}</small>}
         <button type="button" className="tasks-associations-close" onPointerDown={preserveTextFocusOnPointerDown}
           onClick={()=>{if(chooseKind){setChoosingKind(false);setActiveIndex(0);inputRef.current?.focus();return;}
            close();requestAnimationFrame(focusAfterClose);}}>
           {chooseKind?'Back':'Done'}</button>
       </div>
     </div>,document.body)}
 </div>;
}
