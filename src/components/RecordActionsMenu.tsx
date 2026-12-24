import {useId,useRef,useState,type KeyboardEvent} from 'react';
import {useDismissibleDetails} from './useDismissibleDetails';
import {useViewportBoundDetails} from './useViewportBoundDetails';
import {WorkspaceChromeIcon} from './WorkspaceChromeIcon';
import {commandMenuKey,initialCommandMenuFocus} from '../ui-shared/command-menu';

/** Only record-wide actions belong here; relationship controls live in their respective panels. */
export function RecordActionsMenu({onDelete,disabled=false}:{
 onDelete?:()=>Promise<void>;disabled?:boolean;
}){
 const ref=useRef<HTMLDetailsElement>(null);
 const trigger=useRef<HTMLElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const panelId=useId();
 useDismissibleDetails(ref,false);
 useViewportBoundDetails(ref);
 const [open,setOpen]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const actions=()=>Array.from(panel.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')??[])
  .filter(button=>button.closest('[data-ss-command-menu]')===ref.current);
 const enabled=(buttons:HTMLButtonElement[])=>buttons.map(button=>!button.disabled&&button.getAttribute('aria-disabled')!=='true');
 const focusTrigger=()=>{if(ref.current?.isConnected)ref.current.querySelector<HTMLElement>('summary')?.focus({preventScroll:true});};
 const closeMenu=()=>{
  if(ref.current)ref.current.open=false;
  setOpen(false);
  focusTrigger();
 };
 const showMenu=(buttons:HTMLButtonElement[],index:number|null)=>{
  if(!ref.current||disabled)return;
  ref.current.open=true;
  setOpen(true);
  if(index!==null&&buttons[index]?.isConnected)buttons[index].focus({preventScroll:true});
  else focusTrigger();
 };
 const keyDown=(event:KeyboardEvent<HTMLDetailsElement>)=>{
  const menu=ref.current;
  const target=event.target instanceof Element?event.target:null;
  if(!menu||!target)return;
  const owner=target.closest('[data-ss-command-menu],[data-ss-popover-open="true"]');
  if(owner!==menu)return;
  const buttons=actions();
  const activeIndex=buttons.findIndex(button=>button.contains(target));
  const origin=trigger.current?.contains(target)?'trigger':activeIndex>=0?'item':'nested';
  const intent=commandMenuKey({
   key:event.key,open:menu.open,origin,enabled:enabled(buttons),activeIndex,
   defaultPrevented:event.defaultPrevented,isComposing:event.nativeEvent.isComposing,
   ctrlKey:event.ctrlKey,altKey:event.altKey,metaKey:event.metaKey,shiftKey:event.shiftKey,
   triggerDisabled:disabled,
  });
  if(intent.kind==='ignore')return;
  if(intent.kind==='close'&&intent.allowNativeTab){
   closeMenu();
   return; // Native Tab moves to the next/previous control from the summary.
  }
  event.preventDefault();
  event.stopPropagation();
  if(intent.kind==='close')closeMenu();
  if(intent.kind==='focus'){
   if(intent.openFirst)showMenu(buttons,intent.index);
   else buttons[intent.index]?.focus({preventScroll:true});
  }
 };
 const runDelete=async()=>{
  if(!onDelete||busy||disabled)return;
  if(!window.confirm('Delete this record? Only records that pass the CRM relationship/history safety checks can be deleted. This cannot be undone.'))return;
  setBusy(true);setError('');
  try{await onDelete();closeMenu();}
  catch(e){setError(e instanceof Error?e.message:'Unable to delete this record.');}
  finally{setBusy(false);}
 };
 return <details className="ss-record-actions-menu" ref={ref} data-ss-command-menu=""
  onKeyDown={keyDown} onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary ref={trigger} aria-label="More record actions"
   title={disabled?'Record actions unavailable in read-only mode':'More record actions'}
   aria-haspopup="menu" aria-expanded={open} aria-controls={panelId} aria-disabled={disabled}
   onClick={event=>{
    if(disabled)event.preventDefault();
    if(event.defaultPrevented)return;
    event.preventDefault();
    if(ref.current?.open){closeMenu();return;}
    const buttons=actions();
    showMenu(buttons,initialCommandMenuFocus(enabled(buttons)));
   }}>
   <WorkspaceChromeIcon name="more"/>
  </summary>
  <div id={panelId} ref={panel} className="ss-record-actions-popover" role="menu" aria-label="Record actions">
   {onDelete&&<>
    <span aria-hidden="true" className="ss-record-actions-label">Record</span>
    <button type="button" className="is-destructive" role="menuitem" tabIndex={-1} disabled={disabled||busy}
     onClick={()=>void runDelete()}>{busy?'Checking…':'Delete record…'}</button>
   </>}
   {error&&<small role="alert" className="ss-record-menu-error">{error}</small>}
  </div>
 </details>;
}

