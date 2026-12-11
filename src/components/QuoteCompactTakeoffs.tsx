import {isUnitBillingLine} from '../services/quoteUnitBilling';
import {LayoutOccurrenceDialog} from './QuoteMultifamilyReview';
import {QuotePriceRoundingControl} from './QuotePriceRoundingControl';
import {isPriceRoundingLine} from '../services/quotePriceRounding';
import type {QuoteColumns} from '../services/quoteColumnViews';
import {areaColumnFacts,areaColumnGroup} from '../services/quoteEstimateOverview';
import {materialBuyingEvidence} from '../services/materialBuyingEvidence';
import {writeManualSf,writeStoneTotal,type DetailKind} from './QuoteQuickAreaSummary';
import {MaterialBuyingEvidence} from './MaterialBuyingEvidence';
import {isFixtureMeasurement,isMiterScopeField,QUOTE_AREA_SCOPE_META} from '../services/quoteAreaScope';
import {QuoteChargeMenu} from './QuoteChargeMenu';
import {QuoteSinkFaucetFields} from './QuoteSinkFaucetFields';
import {QuoteAreaFabricationDefaults} from './QuoteAreaFabricationDefaults';
import {QuoteRateLineFields} from './QuoteRateLineFields';
import {QuoteOtherLineFields} from './QuoteOtherLineFields';
import {confirmMeasuredTakeoff} from '../services/quoteTakeoffEntry';
import {newAreaTakeoffPiece} from '../services/quoteTakeoffsLite';
import {cadTakeoffSeamLabel} from '../services/cadTakeoffSeams';
import {cadTakeoffEditScope,countMatchingCadLiteRows,type CadLiteTakeoffGroup} from '../services/cadLiteTakeoffImport';
import {CadLiteTakeoffImportDialog} from './CadLiteTakeoffImportDialog';
import {takeoffLayout,takeoffLayoutBlocks,takeoffGroup,takeoffPieceBlocks} from '../services/quoteTakeoffHierarchy';
import {TakeoffLayoutDialog,type LayoutDialogMode} from './TakeoffLayoutDialog';
import {useEffect,useRef,useState,type ReactNode,type CSSProperties,type PointerEvent as ReactPointerEvent,type KeyboardEvent as ReactKeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import type {Quote,QuoteTakeoffLayout,QuoteSection,QuoteTakeoffPiece,QuoteTakeoffSink,QuoteLine,QuoteSplashEdge,TakeoffQuantityBasis} from '../types/quote';
import {quoteLineAmount,quoteLinesTotal} from '../types/quote';
import {useQuoteStore} from '../store/quoteStore';
import {useAuthStore} from '../store/authStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {isGeneralTakeoffSection} from '../services/quoteCustomerPresentation';
import {handleQuickGridKey} from '../services/quoteGridNavigation';
import {quoteSheetEscapeShouldClose} from '../services/quoteSheetEscape';
import {useMobileQuoteSheetFieldReveal} from '../lib/useMobileQuoteSheetFieldReveal';
import {useQuoteSheetFocusReturn} from '../lib/useQuoteSheetFocusReturn';
import {quoteSheetSwipeCanStart,quoteSheetSwipeShouldClose,quoteSheetBackdropShouldClose} from '../services/quoteMobileSheetDismissal';
import {QuoteMobileCellToolbar} from './QuoteMobileCellToolbar';
import {parseQuickGridNumber} from '../services/quoteGridValue';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {newTakeoffPiece,newTakeoffSink,takeoffPieceSf,takeoffPieceSplashSf,
 takeoffPieceSplashEdgeSf,takeoffSplashEdgeHeightIn,takeoffSplashEdgeLengthIn,isSplashEdgeExcluded,
 parseInches,takeoffPieceMiterInches} from '../services/quoteTakeoffsLite';
import {quickAreaSummary} from '../services/quoteQuickAreaSummary';
import {TakeoffSinkCatalog} from './TakeoffCatalogPickers';
import type {QuoteScopeRowRef,QuoteScopeBulkOperation} from '../services/quoteScopeRowBatch';
import {QuoteBulkActionPopover} from './QuoteBulkActionPopover';
import './quote-compact-takeoffs.css';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const sf=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const key=(r:QuoteScopeRowRef)=>[r.kind,r.sectionId??'',r.id,r.edge??''].join(':');
const edgeNames:Record<QuoteSplashEdge,string>={back:'Back',left:'Left',right:'Right'};
function cadScopeFor(auth:ReturnType<typeof useAuthStore.getState>,ownerUserId:string|undefined){
 return cadTakeoffEditScope({mode:auth.mode,ready:auth.ready,userId:auth.user?.id,organizationId:auth.organizationId,
  ownerUserId,teamRole:auth.teamRole,teamDepartment:auth.teamDepartment});
}
function currentCadScope(quote:Quote){
 return useRolePerspectiveStore.getState().activePerspective?null:cadScopeFor(useAuthStore.getState(),quote.ownerUserId);
}
function PieceGroupField({piece,pieces,disabled,onSave}:{
 piece:QuoteTakeoffPiece;pieces:QuoteTakeoffPiece[];disabled:boolean;
 onSave:(group:QuoteTakeoffPiece['takeoffGroup'])=>void;
}){
 const [newName,setNewName]=useState(''),[adding,setAdding]=useState(false);
 const groups=takeoffPieceBlocks(pieces).flatMap(b=>b.group?[b.group]:[]);
 const current=takeoffGroup(piece);
 return <div className="qqt-group-field">
  <label>Piece group<select disabled={disabled} value={adding?'__new':current?.id??''}
   onChange={e=>{
    const value=e.target.value;
    if(value==='__new'){setAdding(true);return;}
    setAdding(false);onSave(groups.find(g=>g.id===value));
   }}>
   <option value="">Ungrouped</option>
   {groups.map((group,index)=><option key={group.id} value={group.id}>{group.name}{groups.filter(g=>g.name===group.name).length>1?' ('+(index+1)+')':''}</option>)}
   <option value="__new">+ New group</option>
  </select></label>
  {adding&&<div className="qqt-group-field-new"><input aria-label="New group name" maxLength={150} value={newName} onChange={e=>setNewName(e.target.value)} disabled={disabled}/>
   <button type="button" disabled={disabled||!newName.trim()} onClick={()=>{onSave({id:'group_'+crypto.randomUUID(),name:newName.trim()});setNewName('');setAdding(false);}}>Create group</button></div>}
 </div>;
}
function TakeoffQuantityField({label, row, units, disabled, onChange}: {
 label: string;
 row: Pick<QuoteTakeoffPiece, 'count' | 'quantityBasis'>;
 units?: number;
 disabled: boolean;
 onChange: (patch: Partial<Pick<QuoteTakeoffPiece, 'count' | 'quantityBasis'>>) => void;
}) {
 const basis = row.quantityBasis;
 const multiplier = basis === 'per-unit' ? units ?? 1 : 1;
 const [error, setError] = useState('');
 const setBasis = (value: string) => {
  setError('');
  if (value === 'per-unit' && units && row.count % units !== 0) {
   setError('Enter a job total divisible by the layout quantity before switching to Per unit.');
   return;
  }
  onChange({quantityBasis: value ? value as TakeoffQuantityBasis : undefined});
 };
 return <>
  {units !== undefined && <label>Quantity basis
   <select value={basis ?? ''} disabled={disabled} onChange={e=>setBasis(e.target.value)}>
    {!basis && <option value="">Job total (legacy layout behavior)</option>}
    <option value="per-job">Per job</option>
    <option value="per-unit">Per unit</option>
   </select>
  </label>}
  <label>{multiplier !== 1 || basis === 'per-unit' ? 'Quantity per unit' : 'Job quantity'}
   <SmallInput alwaysInput label={label} integer disabled={disabled} value={row.count / multiplier}
    commit={value=>{
     const count=(value ?? 0)*multiplier;
     if(count < 1 || count > 1000){setError('Enter a quantity that gives 1–1,000 items for the job.');return;}
     setError('');
     onChange({count});
    }}/>
   {basis==='per-unit' && units !== undefined && <small>{row.count} total across {units} layout {units===1?'unit':'units'}</small>}
  </label>
  {error && <small role="alert">{error}</small>}
 </>;
}
function SmallInput({value,label,commit,inches=false,integer=false,disabled=false,allowNegative=false,alwaysInput=false}:{
 value?:number;label:string;commit:(n:number|undefined)=>void;
 inches?:boolean;integer?:boolean;disabled?:boolean;allowNegative?:boolean;alwaysInput?:boolean;
}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState(value===undefined?'':String(value));
 const cancelled=useRef(false);
 const selectOriginal=useRef(true);
 useEffect(()=>{if(!editing)setDraft(value===undefined?'':String(value));},[value,editing]);
 const save=()=>{
  if(cancelled.current){cancelled.current=false;setEditing(false);return;}
  const raw=draft.trim();
  if(!raw){if(value!==undefined)commit(undefined);setEditing(false);return;}
  const n=inches?parseInches(raw):parseQuickGridNumber(raw);
  if(n!==undefined&&Number.isFinite(n)&&(n>=0||allowNegative)&&(!integer||Number.isInteger(n))){
   if(n!==value)commit(n);
  }else setDraft(value===undefined?'':String(value));
  setEditing(false);
 };
 if(disabled&&!alwaysInput)return <span className="qqt-readonly" title={label}>{value===undefined?'—':String(value)}</span>;
 if(!editing&&!alwaysInput)return <button type="button" data-quick-grid-editable="true" className="qqt-cell-value is-editable"
  aria-label={'Edit '+label} title={'Click or type to edit '+label}
  onClick={()=>{selectOriginal.current=true;setEditing(true);}}
  onKeyDown={event=>{
   if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&/^[0-9.-]$/.test(event.key)){
    event.preventDefault();selectOriginal.current=false;setDraft(event.key);setEditing(true);
   }
  }}
  onPaste={event=>{
   const text=event.clipboardData.getData('text/plain').trim();
   if(!text)return;
   event.preventDefault();selectOriginal.current=false;setDraft(text);setEditing(true);
  }}>{value===undefined?'—':String(value)}</button>;
 return <input className="qqt-input is-editing" data-quick-grid-editable={alwaysInput?undefined:'true'}
   autoFocus={editing} disabled={disabled} type="text" aria-label={label}
  inputMode={integer?'numeric':'decimal'} value={draft} onChange={e=>setDraft(e.target.value)}
  onFocus={e=>{if(selectOriginal.current)e.currentTarget.select();}}
  onBlur={save} onKeyDown={e=>{
   if(e.key==='Enter'||e.key==='Tab')e.currentTarget.blur();
   if(e.key==='Escape'){cancelled.current=true;setDraft(value===undefined?'':String(value));e.currentTarget.blur();}
  }}/>;
}
function SmallText({value,label,commit,disabled=false,placeholder='—'}:{
 value:string;label:string;commit:(value:string)=>void;disabled?:boolean;placeholder?:string;
}){
 const [editing,setEditing]=useState(false);
 const [draft,setDraft]=useState(value);
 const cancelled=useRef(false);
 const selectOriginal=useRef(true);
 useEffect(()=>{if(!editing)setDraft(value);},[value,editing]);
 if(disabled)return <span className="qqt-readonly" title={label}>{value||placeholder}</span>;
 if(!editing)return <button type="button" data-quick-grid-editable="true" className="qqt-cell-value qqt-cell-text is-editable"
  title={value||'Click to enter '+label} aria-label={'Edit '+label}
  onClick={()=>{selectOriginal.current=true;setEditing(true);}}
  onKeyDown={event=>{
   if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key.length===1&&event.key!==' '){
    event.preventDefault();selectOriginal.current=false;setDraft(event.key);setEditing(true);
   }
  }}
  onPaste={event=>{
   const text=event.clipboardData.getData('text/plain');
   if(!text)return;
   event.preventDefault();selectOriginal.current=false;setDraft(text);setEditing(true);
  }}>{value||placeholder}</button>;
 return <input type="text" data-quick-grid-editable="true" className="qqt-text is-editing" autoFocus aria-label={label}
  value={draft} onChange={e=>setDraft(e.target.value)}
  onFocus={e=>{if(selectOriginal.current)e.currentTarget.select();}}
  onBlur={()=>{if(!cancelled.current&&draft!==value)commit(draft);cancelled.current=false;setEditing(false);}}
  onKeyDown={e=>{
   if(e.key==='Enter'||e.key==='Tab')e.currentTarget.blur();
   if(e.key==='Escape'){cancelled.current=true;setDraft(value);e.currentTarget.blur();}
  }}/>;
}
function DetailPopup({quote,section,piece,sink,line,rowRef,onClose,onDuplicate,onDelete}:{
 quote:Quote;section:QuoteSection|null;piece?:QuoteTakeoffPiece;sink?:QuoteTakeoffSink;
 line?:QuoteLine;rowRef:QuoteScopeRowRef;onClose:()=>void;
 onDuplicate:()=>void;onDelete:()=>void;
}){
 const editable=quoteIsCommerciallyEditable(quote),store=useQuoteStore.getState();
 const ref=useRef<HTMLDivElement>(null);
 useMobileQuoteSheetFieldReveal(ref);
 useQuoteSheetFocusReturn(ref);
 const sheetSwipeStart=useRef<{x:number;y:number}|null>(null);
 const sheetMode=useRef<'expanded'|'compact'>('expanded');
 const [sheetExpanded,setSheetExpanded]=useState(true);
 const dragGesture=useRef<{pointerId:number;startY:number;startTop:number;lastTop:number}|null>(null);
 const suppressHandleClick=useRef(false);
 const [moveTarget,setMoveTarget]=useState('');
 const sheetBounds=()=>{
  const panel=ref.current;
  const bottom=panel?.getBoundingClientRect().bottom??
   (window.visualViewport?.height??window.innerHeight);
  const height=window.visualViewport?.height??window.innerHeight;
  const expandedTop=Math.max(12,Math.min(28,height*.03));
  const available=Math.max(240,bottom-expandedTop);
  const compactHeight=Math.max(265,Math.min(480,available*.57));
  return {expandedTop,compactTop:Math.max(expandedTop,bottom-compactHeight),bottom};
 };
 const snapSheet=(mode:'expanded'|'compact')=>{
  const panel=ref.current;
  if(!panel)return;
  sheetMode.current=mode;
  setSheetExpanded(mode==='expanded');
  panel.classList.remove('is-dragging');
  const bounds=sheetBounds();
  if(mode==='expanded')panel.style.removeProperty('--qqt-sheet-top');
  else panel.style.setProperty('--qqt-sheet-top',bounds.compactTop+'px');
 };
 const beginHandleDrag=(event:ReactPointerEvent<HTMLButtonElement>)=>{
  if(event.button!==0)return;
  const panel=ref.current;
  if(!panel)return;
  suppressHandleClick.current=false;
  dragGesture.current={pointerId:event.pointerId,startY:event.clientY,
   startTop:panel.getBoundingClientRect().top,lastTop:panel.getBoundingClientRect().top};
  panel.classList.add('is-dragging');
  event.currentTarget.setPointerCapture(event.pointerId);
 };
 const moveHandleDrag=(event:ReactPointerEvent<HTMLButtonElement>)=>{
  const gesture=dragGesture.current;
  if(!gesture||gesture.pointerId!==event.pointerId)return;
  const panel=ref.current;
  if(!panel)return;
  const bounds=sheetBounds();
  const maxTop=Math.min(bounds.bottom-125,bounds.compactTop+160);
  const newTop=Math.max(bounds.expandedTop,
   Math.min(maxTop,gesture.startTop+event.clientY-gesture.startY));
  gesture.lastTop=newTop;
  panel.style.setProperty('--qqt-sheet-top',newTop+'px');
 };
 const finishHandleDrag=(event:ReactPointerEvent<HTMLButtonElement>,cancelled=false)=>{
  const gesture=dragGesture.current;
  if(!gesture||gesture.pointerId!==event.pointerId)return;
  dragGesture.current=null;
  if(event.currentTarget.hasPointerCapture(event.pointerId))
   event.currentTarget.releasePointerCapture(event.pointerId);
  const dy=event.clientY-gesture.startY;
  const moved=Math.abs(dy)>7;
  suppressHandleClick.current=moved;
  if(cancelled){snapSheet(sheetMode.current);return;}
  if(!moved){snapSheet(sheetMode.current);return;}
  const bounds=sheetBounds();
  if(dy>0&&gesture.lastTop>bounds.compactTop+75){
   ref.current?.classList.remove('is-dragging');
   onClose();
   return;
  }
  const midpoint=(bounds.expandedTop+bounds.compactTop)/2;
  snapSheet(gesture.lastTop>midpoint?'compact':'expanded');
 };
 const handleGripKey=(event:ReactKeyboardEvent<HTMLButtonElement>)=>{
  if(event.key==='ArrowUp'){event.preventDefault();snapSheet('expanded');}
  if(event.key==='ArrowDown'){event.preventDefault();snapSheet('compact');}
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();}
 };
 useEffect(()=>{
  const adjust=()=>{
   if(dragGesture.current)return;
   snapSheet(sheetMode.current);
  };
  window.visualViewport?.addEventListener('resize',adjust);
  window.addEventListener('resize',adjust);
  return()=>{
   window.visualViewport?.removeEventListener('resize',adjust);
   window.removeEventListener('resize',adjust);
  };
 },[]);

 const currentAreaId=rowRef.sectionId;
 const eligibleAreas=quote.sections.filter(s=>!isGeneralTakeoffSection(s)&&s.id!==currentAreaId);
 const canChangeRow=editable&&!!(piece||sink||line)&&
  (!line||!line.takeoffSinkId&&line.quantitySource?.syncMode!=='live');
 const excluded=rowRef.kind==='splash'
  ?!!piece&&(rowRef.edge?isSplashEdgeExcluded(piece,rowRef.edge):
    !!piece.excludedFromQuote||!!piece.excludeSplashFromQuote)
  :rowRef.kind==='piece'?!!piece?.excludedFromQuote
  :rowRef.kind==='sink'?!!sink?.excludedFromContract
  :!!line&&!line.includeInTotal;
 const measuredSf=piece?(rowRef.kind==='splash'?(rowRef.edge
  ?takeoffPieceSplashEdgeSf(piece,rowRef.edge):takeoffPieceSplashSf(piece)):takeoffPieceSf(piece)):null;
 const areaSummary=section?quickAreaSummary(quote,section):null;
 const pieceMeasuredTotal=areaSummary?.measuredSf??0;
 const allocatedPiecePrice=piece&&!piece.excludedFromQuote&&areaSummary?.primary?.includeInTotal&&pieceMeasuredTotal>0
  ?quoteLineAmount(areaSummary.primary)*takeoffPieceSf(piece)/pieceMeasuredTotal:0;
 const sinkSellingPrice=sink&&section?quote.lines
  .filter(item=>item.sectionId===section.id&&item.takeoffSinkId===sink.id&&item.includeInTotal)
  .reduce((sum,item)=>sum+quoteLineAmount(item),0):0;
 const priceLabel=rowRef.kind==='splash'?(excluded?'Excluded':'Included with stone'):
  money.format(piece?allocatedPiecePrice:sink?sinkSellingPrice:line&&line.includeInTotal?quoteLineAmount(line):0);
 const canDeleteLinked=editable&&line?.quantitySource?.syncMode==='live'&&(isMiterScopeField(line.quantitySource.field)||line.quantitySource.field==='splashLf'||isFixtureMeasurement(line.quantitySource.field))&&!line.takeoffSinkId;
 const canMove=canChangeRow&&(eligibleAreas.length>0||rowRef.kind==='line'&&!!currentAreaId);
 const toggleContract=()=>{
  if(!canChangeRow)return;
  const affected=rowRef.kind==='splash'&&piece?.excludedFromQuote&&excluded
   ?[{...rowRef,kind:'piece' as const,edge:undefined},rowRef]:[rowRef];
  store.bulkScopeRows(quote.id,affected,excluded?'restore':'exclude');
 };
 const moveRow=()=>{
  if(!canMove||!moveTarget)return;
  // Splash geometry belongs to its parent piece. Move them together.
  const sourceRef=rowRef.kind==='splash'?{...rowRef,kind:'piece' as const}:rowRef;
  store.bulkScopeRows(quote.id,[sourceRef],'move',moveTarget==='__general'?undefined:moveTarget);
  onClose();
 };
 const closeRef=useRef(onClose);
 closeRef.current=onClose;
 useEffect(()=>{
  const fn=(e:globalThis.KeyboardEvent)=>{
    if(quoteSheetEscapeShouldClose(e,Boolean(ref.current?.contains(e.target as Node)))){
      e.preventDefault();closeRef.current();
    }
  };
  document.addEventListener('keydown',fn);
  ref.current?.querySelector<HTMLButtonElement>('.qqt-close')?.focus();
  return()=>document.removeEventListener('keydown',fn);
 },[piece?.id,sink?.id,line?.id]);
 const patchPiece=(patch:Partial<QuoteTakeoffPiece>)=>{
  if(!section||!piece)return;
  store.updateTakeoffPieces(quote.id,section.id,(section.scope?.takeoffPieces??[])
   .map(p=>p.id===piece.id?{...p,...patch}:p));
 };
 const patchSink=(patch:Partial<QuoteTakeoffSink>)=>{
  if(!section||!sink)return;
  store.updateTakeoffSinks(quote.id,section.id,(section.scope?.takeoffSinks??[])
   .map(s=>s.id===sink.id?{...s,...patch}:s));
 };
 const patchLine=(patch:Partial<QuoteLine>)=>{
  if(line)store.updateLine(quote.id,line.id,patch);
 };
 const title=rowRef.kind==='splash'&&rowRef.edge
  ?edgeNames[rowRef.edge]+' splash · '+(piece?.name||'Piece')
  :piece?.name||sink?.name||line?.description||'Row details';
 return createPortal(<div className="qmb qqt-overlay" onPointerDown={event=>{
   if(event.target!==event.currentTarget)return;
   const active=document.activeElement;
   const typing=active instanceof HTMLElement&&Boolean(ref.current?.contains(active))&&
    active.matches('input,textarea,select,[contenteditable="true"],[role="combobox"]');
   if(!quoteSheetBackdropShouldClose(
     document.documentElement.dataset.ssMobileKeyboard==='open',typing)){
    if(active instanceof HTMLElement)active.blur();
    return;
   }
   onClose();
  }}>
   <div className="qqt-panel" role="dialog" aria-modal="true" ref={ref} aria-label={'Edit '+title}>
    <button type="button" className="qqt-drag-handle" aria-label="Resize details sheet"
     aria-expanded={sheetExpanded}
     aria-description="Drag up to expand, drag down to collapse or dismiss. Use arrow keys to resize."
     onPointerDown={beginHandleDrag} onPointerMove={moveHandleDrag}
     onPointerUp={event=>finishHandleDrag(event)}
     onPointerCancel={event=>finishHandleDrag(event,true)}
     onLostPointerCapture={event=>finishHandleDrag(event,true)}
     onKeyDown={handleGripKey}
     onClick={()=>{
      if(suppressHandleClick.current){suppressHandleClick.current=false;return;}
      snapSheet(sheetMode.current==='expanded'?'compact':'expanded');
     }}>
      <span aria-hidden="true"/>
    </button>
    <header onTouchStart={event=>{
      sheetSwipeStart.current=null;
      if(!quoteSheetSwipeCanStart(event.target instanceof Element?event.target:null,
        document.documentElement.dataset.ssMobileKeyboard==='open',event.touches.length))return;
      const touch=event.touches[0];
      sheetSwipeStart.current={x:touch.clientX,y:touch.clientY};
     }} onTouchEnd={event=>{
      const start=sheetSwipeStart.current;sheetSwipeStart.current=null;
      if(event.changedTouches.length!==1)return;
      const touch=event.changedTouches[0];
      if(quoteSheetSwipeShouldClose(start,{x:touch.clientX,y:touch.clientY},
        document.documentElement.dataset.ssMobileKeyboard==='open'))onClose();
     }} onTouchCancel={()=>{sheetSwipeStart.current=null;}}><div><small>{section?.title??'General'}</small><h2>{title||'Untitled item'}</h2></div>
     <button className="qqt-close" type="button" onClick={onClose} aria-label="Close line details">×</button></header>
    <div className="qqt-panel-body">
     <div className="qqt-detail-facts" aria-label="Takeoff row information">
      {piece&&<div><small>{rowRef.kind==='splash'?'Splash SF':'Measured SF'}</small>
        <strong>{sf.format(measuredSf??0)} SF</strong></div>}
      <div><small>{piece?'Allocated selling price':'Selling price'}</small>
        <strong>{priceLabel}</strong></div>
      <div><small>Contract</small>
       <strong>{excluded?'Excluded':'Included'}</strong></div>
     </div>
     {piece&&rowRef.kind==='splash'&&rowRef.edge&&<>
       <div className="qqt-panel-section-title">
        <strong>{edgeNames[rowRef.edge]} splash</strong>
        <small>Measured from the {piece.name||'parent piece'} countertop</small>
       </div>
       <div className="qqt-two qqt-panel-compact-fields">
        <label>Edge length (in)
         <span className="qqt-static-field">{sf.format(takeoffSplashEdgeLengthIn(piece,rowRef.edge)/Math.max(1,piece.count))}</span>
        </label>
        <label>Splash height (in)
         <SmallInput alwaysInput label={edgeNames[rowRef.edge]+' splash height'} disabled={!editable}
          value={takeoffSplashEdgeHeightIn(piece,rowRef.edge)}
          commit={v=>patchPiece({splashEdgeHeightsIn:{...piece.splashEdgeHeightsIn,
           [rowRef.edge!]:v??piece.splashHeightIn??4}})}/>
        </label>
       </div>
       <p className="qqt-panel-helper">Edge length and quantity follow the parent top. Height and contract inclusion are independent for this splash.</p>
      </>}
     {piece&&rowRef.kind!=='splash'&&<>
       <div className="qqt-panel-section-title"><strong>Piece details</strong>
        <small>Changes to dimensions update linked measurements</small></div>
       <div className="qqt-panel-fields">
        <label>Piece name<input type="text" disabled={!editable} value={piece.name}
         onChange={e=>patchPiece({name:e.target.value})}/></label>
        {section&&<PieceGroupField key={'group:'+piece.id} piece={piece} pieces={section.scope?.takeoffPieces??[]}
         disabled={!editable||!currentCadScope(quote)} onSave={group=>patchPiece({takeoffGroup:group})}/>}
        <label>Length (in)<SmallInput alwaysInput label="Piece length" inches disabled={!editable} value={piece.lengthIn} commit={v=>patchPiece({lengthIn:v})}/></label>
         <label>Width (in)<SmallInput alwaysInput label="Piece width" inches disabled={!editable} value={piece.widthIn} commit={v=>patchPiece({widthIn:v})}/></label>
         <label>Edge profile<input type="text" disabled={!editable} value={piece.edgeProfile??'Flat'}
         onChange={e=>patchPiece({edgeProfile:e.target.value})}/></label>
        <TakeoffQuantityField key={'quantity:'+piece.id} label="Piece quantity" row={piece} disabled={!editable}
         units={section ? takeoffLayout(section)?.quantity : undefined} onChange={patchPiece}/>
        <label>Default splash height (in)<SmallInput alwaysInput label="Default splash height" disabled={!editable}
         value={piece.splashHeightIn??4} commit={v=>patchPiece({splashHeightIn:v??4})}/></label>
       </div>
       {piece.cadSeams&&<div className="qqt-panel-helper">
        <strong>CAD seams (per piece)</strong>
        {(piece.lengthIn!==piece.cadSeams.sourceLengthIn||piece.widthIn!==piece.cadSeams.sourceWidthIn)&&
         <p role="status">Quote dimensions differ from CAD. These seam locations refer to the imported dimensions.</p>}
        <ul>{piece.cadSeams.seams.map(seam=><li key={seam.axis+':'+seam.offsetIn}>{cadTakeoffSeamLabel(seam)}</li>)}</ul>
       </div>}
       <div className="qqt-panel-section-title"><strong>Splash edges</strong>
        <small>Each checked edge has its own Takeoffs row</small></div>
       <div className="qqt-edge-options">
       {([['backsplash','Back'],['leftSplash','Left'],['rightSplash','Right']] as const)
        .map(([field,label])=><label className="qqt-check-label" key={field}>
         <input type="checkbox" disabled={!editable} checked={!!piece[field]}
          onChange={e=>patchPiece({[field]:e.target.checked})}/>{label}</label>)}
       </div>
       <div className="qqt-panel-section-title"><strong>Miter edges</strong>
        <small>{sf.format(takeoffPieceMiterInches(piece))} in selected</small></div>
       <div className="qqt-edge-options">
       {([['miterFront','Front'],['miterLeft','Left'],['miterRight','Right']] as const)
        .map(([field,label])=><label className="qqt-check-label" key={field}>
         <input type="checkbox" disabled={!editable} checked={!!piece[field]}
          onChange={e=>patchPiece({[field]:e.target.checked})}/>{label}</label>)}
       </div>
      </>}
     {sink&&section&&<>
       <label>Sink model / Catalog
        <TakeoffSinkCatalog disabled={!editable} value={sink.name}
         onTextChange={name=>patchSink({name,sinkReference:undefined})}
         onSelect={patchSink}/>
       </label>
       <div className="qqt-two">
        <label>Category<select disabled={!editable} value={sink.category}
          onChange={e=>patchSink({category:e.target.value as QuoteTakeoffSink['category']})}>
          <option value="kitchen">Kitchen</option><option value="vanity">Vanity</option>
          <option value="bar-prep">Bar / Prep</option><option value="laundry">Laundry</option>
          <option value="other">Other</option>
        </select></label>
        <TakeoffQuantityField key={sink.id} label="Sink quantity" row={sink} disabled={!editable}
         units={takeoffLayout(section)?.quantity} onChange={patchSink}/>
        <label>Unit selling price<SmallInput alwaysInput label="Sink unit selling price" value={sink.unitPrice}
          disabled={!editable} commit={v=>patchSink({unitPrice:v})}/></label>
        <label>Private unit cost<SmallInput alwaysInput label="Sink private unit cost" value={sink.internalCostOverride}
          disabled={!editable} commit={v=>patchSink({internalCostOverride:v})}/></label>
       </div>
       <QuoteSinkFaucetFields offsets={sink.faucetHoleOffsetsIn} disabled={!editable} onChange={offsets=>patchSink({faucetHoleOffsetsIn:offsets})}/>
       <div className="qqt-panel-section-title"><strong>Fixture takeoff</strong>
        <small>Selected quantities are available in the Area charge menu.</small></div>
       <label className="qqt-check-label"><input type="checkbox" disabled={!editable}
        checked={!!sink.sinkCutout} onChange={e=>patchSink({sinkCutout:e.target.checked})}/> Count one cutout per sink</label>
       <label className="qqt-check-label"><input type="checkbox" disabled={!editable}
        checked={!!sink.includeFaucetDrilling} onChange={e=>patchSink({includeFaucetDrilling:e.target.checked})}/> Count selected faucet holes</label>
       <label>Hardware per sink<SmallInput alwaysInput label="Hardware per sink" integer disabled={!editable}
        value={sink.hardwarePerSink} commit={value=>{if(value===undefined||value<=1000)patchSink({hardwarePerSink:value});}}/></label>
       <label className="qqt-check-label"><input type="checkbox" disabled={!editable}
         checked={sink.includeInPricing&&!sink.excludedFromContract}
         onChange={e=>store.setTakeoffSinkCharge(quote.id,section.id,sink.id,e.target.checked)}/>
        Include sink in customer price</label>
      </>}
     {line&&<>
       <label>Description<input type="text" disabled={!editable} value={line.description}
        onChange={e=>patchLine({description:e.target.value})}/></label>
       {editable&&line.rateReference&&line.quantitySource?.syncMode!=='live'&&!line.internalOnlyCost&&<QuoteRateLineFields quote={quote} line={line}/>}
       {line.otherReference&&!line.internalOnlyCost&&line.quantitySource?.syncMode!=='live'&&<QuoteOtherLineFields quoteId={quote.id} line={line} disabled={!editable}/>}
       <label>Pricing method<select disabled={!editable||line.quantitySource?.syncMode==='live'} value={line.internalOnlyCost?'internal-only':line.pricingMode}
        onChange={e=>{
         const mode=e.target.value;
         if(mode==='internal-only'){
          if(window.confirm('Absorb this cost privately? It will no longer add to the customer selling price.'))patchLine({internalOnlyCost:true,pricingMode:'none',customerVisible:false,includeInTotal:true});
         }else patchLine({internalOnlyCost:false,pricingMode:mode as QuoteLine['pricingMode']});
        }}>
        <option value="direct">Fixed price</option><option value="quantity-rate">Quantity × rate</option>
        <option value="none">Notes only</option>
        <option value="internal-only">Absorbed cost (private)</option>
        {line.pricingMode==='slab-multiplier'&&<option value="slab-multiplier">Slab multiplier</option>}
       </select></label>
       <div className="qqt-two">
        {line.pricingMode==='quantity-rate'&&<><label>Quantity
         <SmallInput alwaysInput label="Charge quantity" disabled={!editable||line.quantitySource?.syncMode==='live'}
          value={line.quantity} commit={v=>patchLine({quantity:v})}/></label>
         <label>Unit<input value={line.unitLabel??''} disabled={!editable||line.quantitySource?.syncMode==='live'} onChange={e=>patchLine({unitLabel:e.target.value})}/></label></>}
        {line.pricingMode!=='none'&&<label>{line.pricingMode==='quantity-rate'?'Unit rate':'Customer price'}
         <SmallInput alwaysInput label="Customer charge price" disabled={!editable}
          value={line.pricingMode==='quantity-rate'?line.rate:line.amount}
          allowNegative={line.kind==='discount'} commit={v=>patchLine(line.pricingMode==='quantity-rate'?{rate:v}:{amount:v})}/></label>}
        <label>Private unit cost<SmallInput alwaysInput label="Private charge unit cost" disabled={!editable}
         value={line.unitCost} commit={v=>patchLine({unitCost:v})}/></label>
        <label>Private total cost (override)<SmallInput alwaysInput label="Private charge cost" disabled={!editable}
         value={line.internalCost} commit={v=>patchLine({internalCost:v})}/></label>
       </div>
       {line.quantitySource?.syncMode==='live'&&<small>Quantity follows measured {QUOTE_AREA_SCOPE_META[line.quantitySource.field]?.label ?? 'takeoff quantity'}.</small>}
       <label className="qqt-check-label"><input type="checkbox" checked={line.customerVisible&&!line.internalOnlyCost} disabled={!editable||line.internalOnlyCost}
        onChange={e=>patchLine({customerVisible:e.target.checked})}/> Show on customer document</label>
       <label className="qqt-check-label"><input type="checkbox" checked={line.includeInTotal} disabled={!editable}
        onChange={e=>patchLine({includeInTotal:e.target.checked})}/> {line.internalOnlyCost?'Include in private estimate':'Include in selling total'}</label>
       {line.costCategory==='product'&&<div className="qqt-two">
        <label>Supplier<input type="text" disabled={!editable} value={line.supplierName??''}
         onChange={e=>patchLine({supplierName:e.target.value})}/></label>
        <label>SKU<input type="text" disabled={!editable} value={line.productCode??''}
         onChange={e=>patchLine({productCode:e.target.value})}/></label>
       </div>}
      </>}
     <section className="qqt-sheet-options" aria-label="Takeoff row options">
      <h3>Row options</h3>
      <div className="qqt-sheet-option-buttons">
       <button type="button" disabled={!canChangeRow} onClick={toggleContract}>
        {excluded?'✓ Restore to contract':'Strike out · exclude'}
       </button>
       <button type="button" disabled={!canChangeRow} onClick={()=>{
        onDuplicate();onClose();
       }}>⧉ {rowRef.kind==='splash'?'Duplicate parent':'Duplicate'}</button>
       <button type="button" className="is-danger" disabled={!canChangeRow&&!canDeleteLinked}
        onClick={onDelete}>{rowRef.kind==='splash'?'Remove splash':'Delete row'}</button>
      </div>
      {canMove&&<div className="qqt-sheet-move">
       <label>Move {rowRef.kind==='splash'?'parent piece and splash':'row'} to
        <select value={moveTarget} aria-label="Move row to Area"
         onChange={event=>setMoveTarget(event.target.value)}>
         <option value="">Choose destination…</option>
         {eligibleAreas.map(area=><option key={area.id} value={area.id}>{area.title}</option>)}
         {rowRef.kind==='line'&&currentAreaId&&<option value="__general">General</option>}
        </select>
       </label>
       <button type="button" disabled={!moveTarget} onClick={moveRow}>Move</button>
      </div>}
     </section>
    </div>
    <footer><button type="button" onClick={onClose}>Done</button></footer>
   </div>
  </div>,document.querySelector('.sales-app')??document.body);
}
export function QuoteCompactTakeoffs({quote,columns,onAreaDetails,focusArea,onGeneralTakeoff}:{
 quote:Quote;columns:QuoteColumns;onAreaDetails:(areaId:string,kind?:DetailKind)=>void;focusArea?:{id:string}|null;onGeneralTakeoff?:()=>void;
}){
 const store=useQuoteStore.getState(),editable=quoteIsCommerciallyEditable(quote);
 const list=useRef<HTMLDivElement>(null);
 const [detail,setDetail]=useState<{areaId:string|null;id:string;kind:'piece'|'splash'|'sink'|'line';edge?:QuoteSplashEdge}|null>(null);
 const [collapsed,setCollapsed]=useState<Set<string>>(()=>new Set());
 const [generalCollapsed,setGeneralCollapsed]=useState(false);
 const toggleArea=(id:string)=>setCollapsed(old=>{
  const next=new Set(old);if(next.has(id))next.delete(id);else next.add(id);return next;
 });
 useEffect(()=>{
  if(!focusArea)return;
  setCollapsed(old=>{const next=new Set(old);next.delete(focusArea.id);return next;});
  const target=Array.from(list.current?.querySelectorAll<HTMLElement>('[data-area-id]')??[])
   .find(el=>el.dataset.areaId===focusArea.id);
  target?.scrollIntoView({block:'nearest',behavior:'smooth'});
 },[focusArea]);
 const [selected,setSelected]=useState<QuoteScopeRowRef[]>([]);
 const [target,setTarget]=useState('');
 const [moveOpen,setMoveOpen]=useState(false);
 const [defaultsArea,setDefaultsArea]=useState<string|null>(null);
 const {technical,selling:sellingColumns,cost:costColumns,material:materialColumns,review:reviewColumns}=columns;
 const generalMeasured=quote.sections.filter(isGeneralTakeoffSection);
 const layoutBlocks=[...takeoffLayoutBlocks(quote.sections),...generalMeasured.map(area=>({layout:undefined,areas:[area],inconsistent:false}))];
 const areas=layoutBlocks.flatMap(block=>block.areas);
 const generalLines=quote.lines.filter(line=>!line.rateReference?.estimate?.sourcing&&(!line.sectionId||!quote.sections.some(s=>s.id===line.sectionId)||
  quote.sections.some(s=>s.id===line.sectionId&&isGeneralTakeoffSection(s)&&!generalMeasured.some(a=>a.id===s.id))));
 const collapseAll=()=>{setCollapsed(new Set(areas.map(a=>a.id)));setGeneralCollapsed(true);setDefaultsArea(null);};
 const expandAll=()=>{setCollapsed(new Set());setGeneralCollapsed(false);};
 useEffect(()=>{setSelected([]);setDetail(null);setMoveOpen(false);setDefaultsArea(null);setCollapsed(new Set());setGeneralCollapsed(false);},[quote.id]);
 const selectedKeys=new Set(selected.map(key));
 const canDuplicateSelection=selected.every(ref=>ref.kind!=='line'||(()=>{
  const line=quote.lines.find(item=>item.id===ref.id);
  return !!line&&!line.takeoffSinkId&&line.quantitySource?.syncMode!=='live';
 })());
 const changeSelected=(ref:QuoteScopeRowRef,on:boolean)=>setSelected(old=>on?
  [...old.filter(r=>key(r)!==key(ref)),ref]:old.filter(r=>key(r)!==key(ref)));
 const select=(ref:QuoteScopeRowRef)=><input type="checkbox" aria-label={'Select '+(ref.edge?edgeNames[ref.edge]+' splash':ref.kind)+' '+ref.id}
  checked={selectedKeys.has(key(ref))} onChange={e=>changeSelected(ref,e.target.checked)}/>;
 const contract=(ref:QuoteScopeRowRef,isExcluded:boolean)=><button type="button"
  className={'qqt-contract'+(isExcluded?' is-excluded':'')}
  disabled={!editable} onClick={()=>{
    const piece=ref.kind==='splash'?quote.sections.find(section=>section.id===ref.sectionId)
      ?.scope?.takeoffPieces?.find(item=>item.id===ref.id):undefined;
    const refs=ref.kind==='splash'&&piece?.excludedFromQuote&&isExcluded
      ?[{...ref,kind:'piece' as const,edge:undefined},ref]:[ref];
    store.bulkScopeRows(quote.id,refs,isExcluded?'restore':'exclude');
   }}>
   {isExcluded?'Restore':'Include ✓'}</button>;
 const addPiece=(section:QuoteSection)=>{
  if(!editable||!confirmMeasuredTakeoff(quote,section))return;
  store.updateTakeoffPieces(quote.id,section.id,[...(section.scope?.takeoffPieces??[]),newAreaTakeoffPiece(section)]);
 };
 const cadScope=useAuthStore(auth=>cadScopeFor(auth,quote.ownerUserId));
 const cadPerspective=useRolePerspectiveStore(state=>Boolean(state.activePerspective));
 const cadEditable=editable&&!!cadScope&&!cadPerspective;
 const [importStatus,setImportStatus]=useState<{quoteId:string;message:string;undo?:{after:Quote;before:Quote;scope:string}}|null>(null);
 const [cadImport,setCadImport]=useState<{quoteId:string;sectionId?:string;scope:string}|null>(null);
 const [occurrenceEditor,setOccurrenceEditor]=useState<{expected:Quote;layout:QuoteTakeoffLayout;scope:string}|null>(null);
 const [layoutDialog,setLayoutDialog]=useState<{mode:LayoutDialogMode;quoteId:string;scope:string}|null>(null);
 const cadDialogActive=cadEditable&&cadImport?.quoteId===quote.id&&cadImport.scope===cadScope;
 const cadDestination=cadDialogActive&&cadImport?.sectionId
  ?quote.sections.find(section=>section.id===cadImport.sectionId):undefined;
 const openLayoutDialog=(mode:LayoutDialogMode)=>{if(cadScope&&cadEditable)setLayoutDialog({mode,quoteId:quote.id,scope:cadScope});};
 const addCadTakeoffs=(groups:CadLiteTakeoffGroup[],appendFlat:boolean,acknowledgeMatches:boolean):string|undefined=>{
  const live=useQuoteStore.getState().quotes.find(item=>item.id===quote.id);
  const destination=live?.sections.find(item=>item.id===cadImport?.sectionId);
  const scope=live&&currentCadScope(live);
  if(!live||!quoteIsCommerciallyEditable(live)||cadImport?.quoteId!==live.id||
     !scope||scope!==cadImport.scope||!groups.length||groups.some(g=>g.blocked||!g.rows.length)){
   return 'This quote is no longer editable.';
  }
  try{
   let message:string;
   if(appendFlat){
    if(!destination||isGeneralTakeoffSection(destination)||groups.length!==1||groups[0].layout)
     return 'The target Area is unavailable. Import the file as new Areas instead.';
    if(!confirmMeasuredTakeoff(live,destination))return 'Import cancelled; manual measurements retained.';
    const existing=destination.scope?.takeoffPieces??[],group=groups[0];
    if(countMatchingCadLiteRows(group.rows,existing)>0&&!acknowledgeMatches)
     return 'Matching pieces now exist. Review them before adding.';
    const rows=group.rows.map((row,index)=>({...newTakeoffPiece(existing.length+index+1,1,{splashHeightIn:destination.scope?.takeoffDefaultSplashHeightIn,edgeProfile:destination.scope?.takeoffDefaultEdgeProfile}),...row}));
    store.updateTakeoffPieces(live.id,destination.id,[...existing,...rows]);
    const saved=useQuoteStore.getState().quotes.find(q=>q.id===live.id)?.sections
     .find(s=>s.id===destination.id)?.scope?.takeoffPieces??[];
    if(!rows.every(r=>saved.some(p=>p.id===r.id)))return 'Import was not applied. Review the current quote.';
    message='Imported '+rows.length+' piece row(s) into '+destination.title+'.';
   }else{
    const count=store.importCadTakeoffAreas(live.id,groups,acknowledgeMatches);
    if(count!==groups.length)return 'Import was not applied. Review matching Areas and the current quote.';
    message='Imported '+count+' Area(s), preserving Layouts and Groups.';
   }
   const state=useQuoteStore.getState(),after=state.quotes.find(q=>q.id===live.id);
   const before=state.undoStacks[live.id]?.at(-1);
   if(!after||after===live)return 'Import was not applied. Review the current quote.';
   setImportStatus({quoteId:live.id,message,undo:before?{after,before,scope}:undefined});
  }catch{return 'Could not add the takeoffs. Review the current quote before trying again.';}
 };
 // Only undo the exact just-completed snapshot; never undo an intervening
 // edit, cloud refresh, status transition or different quote's history.
 const canUndoCadImport=!!(cadEditable&&importStatus?.quoteId===quote.id&&
  importStatus.undo?.scope===cadScope&&importStatus.undo.after===quote&&store.undoStacks[quote.id]?.at(-1)===importStatus.undo.before);
 const undoCadImport=()=>{
  const state=useQuoteStore.getState(),live=state.quotes.find(item=>item.id===quote.id);
  if(!live||!quoteIsCommerciallyEditable(live)||importStatus?.quoteId!==live.id||
   !importStatus.undo||currentCadScope(live)!==importStatus.undo.scope||live!==importStatus.undo.after||state.undoStacks[live.id]?.at(-1)!==importStatus.undo.before)return;
  state.undoQuote(live.id);
  if(useQuoteStore.getState().undoStacks[live.id]?.at(-1)!==importStatus.undo.before)
   setImportStatus({quoteId:live.id,message:'CAD Lite import undone.'});
 };
 const addSink=(section:QuoteSection)=>store.updateTakeoffSinks(quote.id,section.id,
  [...(section.scope?.takeoffSinks??[]),newTakeoffSink(section.scope?.takeoffLayout?.quantity)]);
 const addLine=(section:QuoteSection|null)=>store.addLine(quote.id,'item',section?.id);
 const setPiece=(section:QuoteSection,piece:QuoteTakeoffPiece,changes:Partial<QuoteTakeoffPiece>)=>
  store.updateTakeoffPieces(quote.id,section.id,(section.scope?.takeoffPieces??[])
   .map(p=>p.id===piece.id?{...p,...changes}:p));
 const setSink=(section:QuoteSection,sink:QuoteTakeoffSink,patch:Partial<QuoteTakeoffSink>)=>
  store.updateTakeoffSinks(quote.id,section.id,(section.scope?.takeoffSinks??[])
   .map(item=>item.id===sink.id?{...item,...patch}:item));
 const duplicateRows=(refs:QuoteScopeRowRef[])=>{
  if(!editable||!refs.length)return;
  const copiesParent=refs.some(ref=>ref.kind==='splash'&&!refs.some(piece=>
    piece.kind==='piece'&&piece.id===ref.id&&piece.sectionId===ref.sectionId));
  if(copiesParent&&!window.confirm(
   'A splash is attached to its measured piece. Duplicating this splash also copies its parent piece and all attached splash edges. Continue?'
  ))return;
  const created=store.duplicateScopeRows(quote.id,refs);
  if(created)setSelected([]);
 };
 const deleteRow=(ref:QuoteScopeRowRef)=>{
  if(!editable)return;
  const section=quote.sections.find(s=>s.id===ref.sectionId);
  if(ref.kind==='line'){
   const line=quote.lines.find(l=>l.id===ref.id);
   if(!line||line.takeoffSinkId||line.quantitySource?.syncMode==='live'&&!(isMiterScopeField(line.quantitySource.field)||line.quantitySource.field==='splashLf'||isFixtureMeasurement(line.quantitySource.field)))return;
   if(window.confirm('Delete this charge? You can Undo.'))store.deleteLine(quote.id,line.id);
   return;
  }
  if(!section)return;
  if(ref.kind==='sink'){
   if(window.confirm('Delete this sink? You can Undo.'))
    store.updateTakeoffSinks(quote.id,section.id,(section.scope?.takeoffSinks??[]).filter(s=>s.id!==ref.id));
  }else if(ref.kind==='piece'){
   if(window.confirm('Delete this measured piece and its attached splash? You can Undo.'))
    store.updateTakeoffPieces(quote.id,section.id,(section.scope?.takeoffPieces??[]).filter(p=>p.id!==ref.id));
  }else if(ref.kind==='splash'){
   const description=ref.edge?edgeNames[ref.edge]+' splash':'all splash edges';
   if(window.confirm('Remove '+description+'? The measured top remains, and Undo is available.'))
    store.bulkScopeRows(quote.id,[ref],'delete');
  }
 };
 const setChargeTotal=(line:QuoteLine,total:number|undefined)=>{
  if(line.quantitySource?.syncMode==='live'||line.internalOnlyCost||line.pricingMode==='none')return;
  if(line.pricingMode==='quantity-rate'&&(line.quantity??0)>0)
   store.updateLine(quote.id,line.id,{rate:total===undefined?undefined:
    Math.round(total/(line.quantity??1)*10000)/10000});
  else store.updateLine(quote.id,line.id,{pricingMode:'direct',amount:total,rate:undefined});
 };
 const apply=(operation:QuoteScopeBulkOperation)=>{
  if(!selected.length||!editable||(operation==='move'&&!target))return;
  if(operation==='delete'&&!window.confirm('Delete '+selected.length+' selected takeoff row(s)? Measurements and charges are removed; Undo is available.'))return;
  if(operation==='move'&&selected.some(r=>r.kind==='splash'&&!selected.some(p=>
   p.kind==='piece'&&p.id===r.id&&p.sectionId===r.sectionId)))return;
  const targetId=target==='general'?undefined:target;
  const valid=operation!=='move'||target==='general'
   ?operation!=='move'||selected.every(r=>r.kind==='line')
   :areas.some(s=>s.id===target&&!isGeneralTakeoffSection(s));
  if(!valid)return;
  store.bulkScopeRows(quote.id,selected,operation,targetId);
  setSelected([]);
 };
 const areaById=new Map(quote.sections.map(a=>[a.id,a]));
 const lineById=new Map(quote.lines.map(l=>[l.id,l]));
 const pieceById=new Map(quote.sections.flatMap(a=>(a.scope?.takeoffPieces??[]).map(p=>[a.id+':'+p.id,p] as const)));
 const sinkById=new Map(quote.sections.flatMap(a=>(a.scope?.takeoffSinks??[]).map(s=>[a.id+':'+s.id,s] as const)));
 const optionalHeaders=[
  ...(materialColumns?['Material / model','Supplier','Price effective'].map(label=>({label,group:'material'})):[]),
  ...(technical?['Edge profile','Splash edges','Miter (IN)','Seams / holes'].map(label=>({label,group:'technical'})):[]),
  ...(sellingColumns?['Unit','Sell / unit'].map(label=>({label,group:'selling'})):[]),
  ...(costColumns?['Private unit cost','Private total cost'].map(label=>({label,group:'cost'})):[]),
  ...(reviewColumns?[{label:'Measurement / price source',group:'review'}]:[]),
 ];
 const expandedColumns=(ref:QuoteScopeRowRef,edit:()=>void)=>{
  const area=areaById.get(ref.sectionId??''),piece=pieceById.get(ref.sectionId+':'+ref.id),
   sink=sinkById.get(ref.sectionId+':'+ref.id),line=lineById.get(ref.id);
  const top=ref.kind==='piece'?piece:undefined;
  const splashRow=ref.kind==='splash'&&ref.edge&&piece;
  const detailButton=(label:string,value:string)=><button type="button" className="qqt-column-detail" aria-label={label} onClick={edit}>{value}</button>;
  const miter=top?takeoffPieceMiterInches(top):undefined;
  const splashEdges=top?(['backsplash','leftSplash','rightSplash'] as const).map((key,i)=>top[key]?['B','L','R'][i]:null).filter(Boolean).join(' · '):'';
  const rate=sink?.unitPrice??line?.rate;
  const unit=sink?'EA':line?.unitLabel??line?.rateReference?.snapshot?.unit;
  const unitCost=sink?(sink.internalCostOverride??sink.sinkReference?.snapshot?.internalCost)
   :line?.unitCost??line?.otherReference?.snapshot?.internalCost;
  const totalCost=sink?(unitCost===undefined?undefined:unitCost*sink.count):
   line?(line.internalCost??(unitCost===undefined||line.quantity===undefined?undefined:unitCost*line.quantity)):undefined;
  const editRate=(value:number|undefined)=>{
   if(!editable)return;
   if(sink&&area)setSink(area,sink,{unitPrice:value});
   else if(line)store.updateLine(quote.id,line.id,{rate:value});
  };
  const cells:ReactNode[]=[];
  if(materialColumns){
   const material=piece?area?.scope?.takeoffMaterialReference:undefined;
   const sinkSnapshot=sink?.sinkReference?.snapshot;
   const lineSnapshot=line?.materialReference?.snapshot??line?.sinkReference?.snapshot??line?.otherReference?.snapshot;
   const supplier=material?.snapshot?.supplier??sinkSnapshot?.supplier??lineSnapshot?.supplier??line?.supplierName;
   const date=piece?materialBuyingEvidence(material).effectiveDate:sinkSnapshot?.effectiveDate??
    line?.materialReference?.snapshot?.sourceEffectiveDate??line?.sinkReference?.snapshot?.effectiveDate??line?.rateReference?.snapshot?.effectiveDate;
   const materialLabel=piece?area?.scope?.takeoffMaterial:sink?sink.name:line?.materialReference?.snapshot?.materialName??
    line?.otherReference?.snapshot?.itemName??line?.sinkReference?.snapshot?.sinkModelName;
   const openMaterial=()=>piece&&area?onAreaDetails(area.id,'material'):edit();
   cells.push(materialLabel?<button type="button" className="qqt-column-detail" onClick={openMaterial}>{materialLabel}</button>:'—',
    supplier?<button type="button" className="qqt-column-detail" onClick={openMaterial}>{supplier}</button>:'—',
    date?<button type="button" className="qqt-column-detail" onClick={openMaterial}>{date}</button>:
     materialLabel?'Undated':'—');
  }
  if(technical)cells.push(
   top?detailButton('Edit edge profile for '+top.name,top.edgeProfile??'Flat'):'—',
   top?detailButton('Edit splash edges for '+top.name,splashEdges||'Add edges'):splashRow?ref.edge:'—',
   top?detailButton('Edit miter edges for '+top.name,miter?sf.format(miter)+' IN':'Add edges'):'—',
   sink?detailButton('Edit faucet holes for '+sink.name,(sink.faucetHoleOffsetsIn??[0]).length+' holes'):
    top?.cadSeams?detailButton('View CAD seams for '+top.name,top.cadSeams.seams.length+' seams'):'—',
  );
  if(sellingColumns)cells.push(unit??(piece?'SF':'—'),
   sink||line?.pricingMode==='quantity-rate'?<SmallInput label={'Selling unit rate '+ref.id} value={rate}
    disabled={!editable||!!line?.internalOnlyCost} commit={editRate} allowNegative={line?.kind==='discount'}/>:top&&area?<button type="button" className="qqt-column-detail" onClick={()=>onAreaDetails(area.id,'price')}>Area price</button>:'—');
  if(costColumns)cells.push(
   sink||line?detailButton('Edit unit cost '+ref.id,unitCost===undefined?'Unknown':money.format(unitCost)):top&&area?<button type="button" className="qqt-column-detail" onClick={()=>onAreaDetails(area.id,'cost')}>Area cost</button>:'—',
   sink||line?detailButton('Edit total cost '+ref.id,totalCost===undefined?'Unknown':money.format(totalCost)):'—');
  if(reviewColumns)cells.push(piece?(piece.cadSeams?'CAD seam snapshot':'Measured'):
   sink?(sink.sinkReference?.snapshot?'Catalog snapshot':'Manual sink'):
    line?.quantitySource?.syncMode==='live'?'Linked quantity':line?.rateReference?.snapshot?'Rate snapshot':'Manual charge');
  return cells.map((cell,i)=><div className="qqt-cell qqt-optional-cell" data-quote-column={optionalHeaders[i]?.group} key={optionalHeaders[i]?.label??i}>{cell}</div>);
 };
 const row=(ref:QuoteScopeRowRef,area:string,description:ReactNode,qty:ReactNode,length:ReactNode,
  width:ReactNode,sfValue:ReactNode,price:ReactNode,excluded:boolean,edit:()=>void,issue=false,
  remove?:()=>void,duplicate?:()=>void)=>
  <div className={'qqt-row qqt-grid'+(excluded?' is-excluded':'')+(issue?' has-issue':'')}
   key={key(ref)} data-quick-grid-row={key(ref)}>
   <div className="qqt-cell qqt-check">{select(ref)}</div>
   <div className="qqt-cell qqt-area" title={area}>{area}</div>
   <div className="qqt-cell qqt-description">{description}</div>
   <div className={'qqt-cell'+(typeof qty==='number'||typeof qty==='string'?' qqt-derived-cell':'')}>{qty}</div>
   <div className={'qqt-cell'+(typeof length==='string'?' qqt-derived-cell':'')}>{length}</div>
   <div className={'qqt-cell'+(typeof width==='string'?' qqt-derived-cell':'')}>{width}</div>
   <div className="qqt-cell qqt-number qqt-derived-cell">{sfValue}</div>
   <div className="qqt-cell qqt-number">{price}</div>
   <div className="qqt-cell">{contract(ref,excluded)}</div>
   <div className="qqt-cell qqt-actions">
    <button type="button" className="qqt-more-button"
     aria-label={'More options for '+area+' '+(ref.edge?edgeNames[ref.edge]+' splash':ref.kind)+' '+ref.id}
     title="More details and actions" onClick={edit}>⋯</button>
    <button type="button" className="qqt-edit-button qqt-desktop-action"
     aria-label={'More settings for '+area+' '+ref.kind} onClick={edit} title="Detailed settings">✎</button>
    <button type="button" className="qqt-duplicate-button qqt-desktop-action" disabled={!editable||!duplicate}
     aria-label={'Duplicate '+area+' '+ref.kind}
     title={ref.kind==='splash'?'Duplicate parent piece and attached splashes':'Duplicate row (Undo available)'}
     onClick={duplicate}>⧉</button>
    <button type="button" className="qqt-delete-button qqt-desktop-action" disabled={!editable||!remove}
     aria-label={'Delete '+area+' '+ref.kind} title="Delete row (Undo available)"
     onClick={remove}>×</button>
   </div>
   {expandedColumns(ref,edit)}
  </div>;
 const mobileColumnHeader=(groupLabel:string)=>
  <div className="qqt-mobile-header qqt-workbook-grid" role="row"
   aria-label={'Columns for '+groupLabel+': select, piece name, quantity, length, width and more'}>
   {['','Piece / Item','Qty','L','W',''].map((heading,index)=>
    <div key={index} role="columnheader" className="qqt-mobile-column"
     aria-label={heading||(index===0?'Select':'More options')}>{heading||(
      index===5?<span aria-hidden="true">⋯</span>:null)}</div>)}
  </div>;
 return <section className={'qqt-workspace'+(optionalHeaders.length?' qqt-has-optional':'')} style={{'--qqt-extra-count':optionalHeaders.length} as CSSProperties} aria-label="Takeoffs spreadsheet">
  <QuoteMobileCellToolbar grid={list}/>
  <header className="qqt-heading">
   <div className="qqt-heading-instructions"><h3>Areas &amp; Takeoffs</h3>
    <span className="qqt-desktop-hint">Click, type or paste to edit · Tab/Enter to move · pencil for more</span>
    <span className="qqt-mobile-hint">Tap a cell to edit · ⋯ for options</span></div>

  </header>
   <div className="qqt-hierarchy-tools" role="group" aria-label="Layout and CAD import tools">
    <button type="button" disabled={!cadEditable} onClick={()=>{if(cadScope&&cadEditable)setCadImport({quoteId:quote.id,scope:cadScope});}}>Import CAD Lite</button>
    <button type="button" disabled={!cadEditable} onClick={()=>openLayoutDialog({kind:'new'})}>+ Layout</button>
    <span className="qqt-hierarchy-spacer"/>
    <button type="button" disabled={!areas.length&&!generalLines.length} onClick={collapseAll}>Collapse all</button>
    <button type="button" disabled={!collapsed.size&&!generalCollapsed} onClick={expandAll}>Expand all</button>
   </div>
  {!areas.length&&!generalLines.length&&<div className="qqt-empty-project"><strong>Start your quote</strong><p>Add an Area for a quick SF estimate, create a repeating Layout, or import measured CAD Lite work. You can edit the project structure anytime.</p></div>}
  <QuoteBulkActionPopover count={selected.length}
   onClear={()=>{setSelected([]);setTarget('');setMoveOpen(false);}}
   actions={[
    {id:'duplicate',label:'Duplicate selected takeoff rows',icon:'copy',
     disabled:!editable||!canDuplicateSelection,onClick:()=>duplicateRows(selected)},
    {id:'exclude',label:'Strike out selected rows',icon:'strike',disabled:!editable,onClick:()=>apply('exclude')},
    {id:'restore',label:'Restore selected rows',icon:'restore',disabled:!editable,onClick:()=>apply('restore')},
    {id:'move',label:'Move selected rows to another Area',icon:'move',
     disabled:!editable,active:moveOpen,onClick:()=>setMoveOpen(v=>!v)},
    {id:'delete',label:'Delete selected takeoff rows',icon:'delete',danger:true,
     disabled:!editable,onClick:()=>apply('delete')},
   ]}>
    {moveOpen&&<div className="qba-edit-flyout" role="group" aria-label="Move selected rows">
     <select aria-label="Move selected rows to Area" value={target} onChange={e=>setTarget(e.target.value)}>
      <option value="">Destination…</option>
      {areas.map(area=><option value={area.id} key={area.id}>{area.title}</option>)}
      <option value="general">General · charges only</option>
     </select>
     <button type="button" disabled={!target} onClick={()=>{apply('move');setMoveOpen(false);}}>Move</button>
    </div>}
  </QuoteBulkActionPopover>
  {importStatus?.quoteId===quote.id&&<div className="cad-lite-import-status">
   <span role="status">{importStatus.message}</span>
   {canUndoCadImport&&<button type="button" onClick={undoCadImport}>Undo import</button>}
  </div>}
  {cadDialogActive&&(!cadImport?.sectionId||cadDestination)&&<CadLiteTakeoffImportDialog key={quote.id+':'+(cadDestination?.id??'project')}
   quote={quote} areaTitle={cadDestination?.title} existing={cadDestination?.scope?.takeoffPieces??[]}
   onClose={()=>setCadImport(null)} onAdd={addCadTakeoffs}/>}
  {cadEditable&&occurrenceEditor?.expected.id===quote.id&&occurrenceEditor.scope===cadScope&&
   <LayoutOccurrenceDialog layout={occurrenceEditor.layout} onClose={()=>setOccurrenceEditor(null)}
    onSave={(rows,variant)=>store.changeTakeoffLayoutOccurrences(quote.id,occurrenceEditor.layout.id,rows,variant,occurrenceEditor.expected)}/>}
  {cadEditable&&layoutDialog?.quoteId===quote.id&&layoutDialog.scope===cadScope&&<TakeoffLayoutDialog mode={layoutDialog.mode}
   onClose={()=>setLayoutDialog(null)} onSave={(layout,areaName)=>{
    const live=useQuoteStore.getState().quotes.find(q=>q.id===quote.id);
    if(!live||currentCadScope(live)!==layoutDialog.scope)return 'This quote is no longer editable.';
    const mode=layoutDialog.mode;
    if(mode.kind==='quantity'){
     const current=takeoffLayoutBlocks(live.sections).find(b=>b.layout?.id===layout.id);
     if(!current?.layout||current.layout.quantity!==mode.layout.quantity)return 'The layout changed. Close and reopen the editor.';
     return store.changeTakeoffLayoutQuantity(quote.id,layout.id,layout.quantity);
    }
    if(!store.addTakeoffLayoutArea(quote.id,layout,areaName))return 'The layout or Area could not be added.';
   }}/> }
  <div className="qqt-scroll" role="region" aria-label="Takeoff detail rows" tabIndex={0} ref={list}
   onKeyDownCapture={event=>handleQuickGridKey(event,event.currentTarget)}>
   <div className="qqt-header qqt-grid">
    {['','Area','Piece / Item','Qty','Length (in)','Width (in)','Square feet','Selling price','Contract','Actions']
     .map((h,i)=><div key={i} className="qqt-cell">{h}</div>)}
    {optionalHeaders.map(h=><div key={h.label} data-quote-column={h.group} className="qqt-cell qqt-optional-cell">{h.label}</div>)}
   </div>
   {layoutBlocks.map(block=><div key={block.layout?.id??block.areas[0].id} className={block.layout?'qqt-layout-block':'qqt-standalone-area'}>
    {block.layout&&<div className="qqt-layout-heading">
     <div><small>LAYOUT</small><strong>{block.layout.name}{block.layout.variant?' · '+block.layout.variant:''}</strong><span>×{block.layout.quantity} units · {block.areas.length} Area(s)</span></div>
     <div className="qqt-layout-actions">
      {block.inconsistent?<span role="status">Conflicting layout details</span>:<>
       {!block.layout.occurrences?.length&&<button type="button" disabled={!cadEditable} onClick={()=>openLayoutDialog({kind:'quantity',layout:block.layout!})}>Change units</button>}
       <button type="button" disabled={!cadEditable} onClick={()=>{if(cadScope)setOccurrenceEditor({expected:quote,layout:block.layout!,scope:cadScope});}}>Building and floor</button>
       <button type="button" disabled={!cadEditable} onClick={()=>openLayoutDialog({kind:'area',layout:block.layout!})}>+ Layout Area</button>
      </>}
     </div>
    </div>}
    {block.areas.map(section=>{
    const pieces=section.scope?.takeoffPieces??[],sinks=section.scope?.takeoffSinks??[];
    const summary=quickAreaSummary(quote,section);
    const primary=summary.primary;
    const otherLines=[...summary.specialty,...summary.sinkLines.filter(l=>!l.takeoffSinkId)].filter(l=>!isPriceRoundingLine(l)&&!isUnitBillingLine(l));
    const pieceTotal=summary.measuredSf;
    const isCollapsed=collapsed.has(section.id);
    const contentId='qqt-area-work-'+section.id;
    return <div className={'qqt-area-block'+(isCollapsed?' is-collapsed':'')} key={section.id} data-area-id={section.id}>
     <div className="qqt-group qqt-unified-area-heading">
      <div className="qqt-area-identity">
       <button type="button" className="qqt-area-collapse" aria-label={(isCollapsed?'Expand ':'Collapse ')+section.title} aria-expanded={!isCollapsed} aria-controls={contentId} onClick={()=>toggleArea(section.id)}>{isCollapsed?'▸':'▾'}</button>
       <button type="button" className="qqt-area-name" aria-label={'Area settings for '+section.title} onClick={()=>onAreaDetails(section.id)}>{section.title||'New Area'}</button>
       <span>{pieces.length} piece{pieces.length===1?'':'s'} · {sf.format(summary.billedSf)} SF</span>
      </div>
      <div className="qqt-area-summary-values">
       <button type="button" className="qqt-area-stone" aria-label={'Material for '+section.title} onClick={()=>onAreaDetails(section.id,'material')}>
        <small>Material</small><strong>{section.scope?.takeoffMaterial||'Select material'}</strong>
        {section.scope?.takeoffMaterialReference&&!materialColumns&&<MaterialBuyingEvidence reference={section.scope.takeoffMaterialReference} compact/>}
       </button>
       <div className="qqt-area-summary-field"><small>Billable SF</small>
        {summary.hasMeasuredPieces?<button type="button" aria-label={'Billable SF for '+section.title} onClick={()=>onAreaDetails(section.id,'sf')}>{sf.format(summary.billedSf)}</button>:
         <SmallInput label={'Manual square feet for '+section.title} value={section.scope?.countertopSf??summary.billedSf} disabled={!editable} commit={v=>writeManualSf(quote,section,v)}/>}
       </div>
       <div className="qqt-area-summary-field"><small>Material sell</small>
        {primary&&primary.includeInTotal&&primary.pricingMode!=='none'&&primary.pricingMode!=='slab-multiplier'?<SmallInput label={'Material selling total for '+section.title} value={primary.pricingMode==='quantity-rate'&&primary.rate===undefined||primary.pricingMode==='direct'&&primary.amount===undefined?undefined:summary.materialPrice} disabled={!editable} commit={v=>writeStoneTotal(quote,section,v)}/>:
         <button type="button" aria-label={'Selling price for '+section.title} onClick={()=>onAreaDetails(section.id,'price')}>{primary?money.format(summary.materialPrice):'Set price'}</button>}
       </div>
      </div>
      <div className="qqt-area-total-control"><strong className="qqt-area-price" title="Area total, including all included charges">{money.format(summary.total)}</strong>{!isGeneralTakeoffSection(section)&&<QuotePriceRoundingControl quote={quote} area={section}/>}</div>
     </div>
     {!isGeneralTakeoffSection(section)&&Object.values(columns).some(Boolean)&&<div className="qqt-unified-area-facts"
      aria-label={'Additional columns for '+section.title}>
      {areaColumnFacts(quote,section,columns).map(f=><button type="button" key={f.label}
       className={f.warning?'is-attention':''} data-quote-column={areaColumnGroup(f.label)} onClick={()=>onAreaDetails(section.id,f.destination)}>
       <small>{f.label}</small><strong>{f.value}</strong></button>)}
     </div>}
     <div id={contentId} hidden={isCollapsed} className="qqt-area-work">
      <div className="qqt-unified-area-actions qqt-area-actions">
       <button type="button" onClick={()=>onAreaDetails(section.id)} title="Edit Area settings, material, costs and charges">Area details</button>
       <button type="button" aria-expanded={defaultsArea===section.id} onClick={()=>setDefaultsArea(old=>old===section.id?null:section.id)}>Defaults</button>
       <button disabled={!editable} type="button" onClick={()=>addPiece(section)}>+ Piece</button>
       {!isGeneralTakeoffSection(section)&&<button disabled={!cadEditable} type="button" onClick={()=>{if(cadScope&&cadEditable)setCadImport({quoteId:quote.id,sectionId:section.id,scope:cadScope});}}>Import CAD Lite</button>}
       <button disabled={!editable} type="button" onClick={()=>addSink(section)}>+ Sink</button>
       <QuoteChargeMenu quote={quote} section={section} onAdded={id=>setDetail({areaId:section.id,id,kind:'line'})}/>
       <button disabled={!editable} type="button" title="Duplicate this Area"
        onClick={()=>store.duplicateArea(quote.id,section.id)}>⧉ Area</button>
      </div>
     {defaultsArea===section.id&&<QuoteAreaFabricationDefaults key={section.id} quote={quote} section={section}
      selectedIds={selected.filter(r=>r.kind==='piece'&&r.sectionId===section.id).map(r=>r.id)}/>}
     {mobileColumnHeader(section.title)}
     {takeoffPieceBlocks(pieces).map((pieceBlock,index)=><div className="qqt-piece-block" key={pieceBlock.group?.id??'ungrouped'}>
      {pieceBlock.group?<div className="qqt-piece-group-heading"><small>GROUP</small><strong>{pieceBlock.group.name}</strong><span>{pieceBlock.pieces.length} piece(s)</span></div>:
       pieces.some(p=>takeoffGroup(p))?<div className="qqt-piece-group-heading"><small>UNGROUPED</small></div>:null}
      {pieceBlock.pieces.map(piece=>{
      const topSf=takeoffPieceSf(piece);
      const allocated=pieceTotal>0&&!piece.excludedFromQuote&&primary?.includeInTotal
       ?quoteLineAmount(primary)*topSf/pieceTotal:0;
      const ref:QuoteScopeRowRef={kind:'piece',id:piece.id,sectionId:section.id};
      const edit=()=>setDetail({areaId:section.id,id:piece.id,kind:'piece'});
      return <div key={piece.id}>
       {row(ref,section.title,<SmallText label={'Piece name '+piece.id} value={piece.name} disabled={!editable}
         commit={name=>setPiece(section,piece,{name})}/>,
        <SmallInput label={'Quantity '+piece.name} integer disabled={!editable} value={piece.count}
         commit={v=>{if(v!==undefined&&v>0)setPiece(section,piece,{count:v});}}/>,
        <SmallInput label={'Length '+piece.name} inches disabled={!editable} value={piece.lengthIn}
         commit={v=>setPiece(section,piece,{lengthIn:v})}/>,
        <SmallInput label={'Width '+piece.name} inches disabled={!editable} value={piece.widthIn}
         commit={v=>setPiece(section,piece,{widthIn:v})}/>,
        sf.format(topSf),<span className="qqt-readonly" title="Allocated Area price; not a second billable line">
         {money.format(allocated)}</span>,!!piece.excludedFromQuote,edit,!piece.lengthIn||!piece.widthIn,
         ()=>deleteRow(ref),()=>duplicateRows([ref]))}
       {([
        ['back','backsplash','Back'],['left','leftSplash','Left'],['right','rightSplash','Right']
        ] as const).filter(([,field])=>piece[field]).map(([edge,,label])=>{
         const splashRef:QuoteScopeRowRef={kind:'splash',edge,id:piece.id,sectionId:section.id};
         const splashExcluded=isSplashEdgeExcluded(piece,edge);
         return row(splashRef,section.title,<span className="qqt-splash-name">↳ {label} splash</span>,
          piece.count,
          edge==='back'?piece.lengthIn??'—':piece.widthIn??'—',
          <SmallInput label={label+' splash height '+piece.name} disabled={!editable}
           value={takeoffSplashEdgeHeightIn(piece,edge)}
           commit={value=>setPiece(section,piece,{splashEdgeHeightsIn:{
            ...piece.splashEdgeHeightsIn,[edge]:value??piece.splashHeightIn??4}})}/>,
          sf.format(takeoffPieceSplashEdgeSf(piece,edge)),
          <span className="qqt-readonly" title="Splash is part of the area's stone price">Included in stone</span>,
          splashExcluded,
          ()=>setDetail({areaId:section.id,id:piece.id,kind:'splash',edge}),false,
          ()=>deleteRow(splashRef),()=>duplicateRows([splashRef]));
       })}
      </div>;
     })}</div>)}
     {sinks.map(sink=>{
      const ref:QuoteScopeRowRef={kind:'sink',id:sink.id,sectionId:section.id};
      const sinkAmount=quote.lines.filter(l=>l.sectionId===section.id&&l.takeoffSinkId===sink.id&&l.includeInTotal)
       .reduce((sum,line)=>sum+quoteLineAmount(line),0);
      return row(ref,section.title,
       <SmallText label={'Sink model '+sink.id} value={sink.name} disabled={!editable}
         placeholder="Choose sink" commit={name=>setSink(section,sink,{name,sinkReference:undefined})}/>,
       <SmallInput label={'Sink quantity '+sink.name} value={sink.count} integer disabled={!editable}
        commit={v=>{if(v!==undefined&&v>=1)setSink(section,sink,{count:v});}}/>,
       '—','—','—',
       <SmallInput label={'Sink selling total '+sink.name} value={sinkAmount} disabled={!editable}
        commit={v=>{if(v!==undefined&&sink.count>0)
         setSink(section,sink,{unitPrice:Math.round(v/sink.count*100)/100});}}/>,
       !!sink.excludedFromContract,
       ()=>setDetail({areaId:section.id,id:sink.id,kind:'sink'}),!sink.name.trim(),
       ()=>deleteRow(ref),()=>duplicateRows([ref]));
     })}
     {otherLines.map(line=>{
       const ref:QuoteScopeRowRef={kind:'line',id:line.id,sectionId:section.id};
       return row(ref,section.title,
        <SmallText label={'Charge description '+line.id} value={line.description} disabled={!editable}
         commit={description=>store.updateLine(quote.id,line.id,{description})}/>,
        line.pricingMode==='quantity-rate'
         ?<SmallInput label={'Charge quantity '+line.id} value={line.quantity} disabled={!editable||line.quantitySource?.syncMode==='live'}
           commit={v=>store.updateLine(quote.id,line.id,{quantity:v})}/>
         :line.quantity??1,
        '—','—','—',
        <SmallInput label={'Charge selling total '+line.id} value={line.includeInTotal?quoteLineAmount(line):0}
         disabled={!editable||line.quantitySource?.syncMode==='live'||!line.includeInTotal||line.internalOnlyCost||line.pricingMode==='none'}
         allowNegative={line.kind==='discount'} commit={v=>setChargeTotal(line,v)}/>,
        !line.includeInTotal,
        ()=>setDetail({areaId:section.id,id:line.id,kind:'line'}),false,
        ()=>deleteRow(ref),line.quantitySource?.syncMode==='live'||line.takeoffSinkId
         ?undefined:()=>duplicateRows([ref]));
      })}
     {!pieces.length&&!sinks.length&&!otherLines.length&&
      <div className="qqt-empty">No takeoffs yet. Add a piece, sink or charge.</div>}
     </div>
    </div>;
   })}</div>)}
   <div className="qqt-area-block"><div className="qqt-group qqt-general-group">
    <div className="qqt-area-identity"><button type="button" className="qqt-area-collapse" aria-expanded={!generalCollapsed} aria-controls="qqt-general-work" aria-label={(generalCollapsed?'Expand':'Collapse')+' General'} onClick={()=>setGeneralCollapsed(v=>!v)}>{generalCollapsed?'▸':'▾'}</button><strong>General</strong></div>
    <span>Project-wide charges and adjustments</span>
    <strong className="qqt-area-price">{money.format(quoteLinesTotal(generalLines))}</strong></div>
    <div id="qqt-general-work" hidden={generalCollapsed}>
     <div className="qqt-unified-area-actions"><QuoteChargeMenu quote={quote} onAdded={id=>setDetail({areaId:null,id,kind:'line'})}/>{onGeneralTakeoff&&!generalMeasured.length&&<button type="button" disabled={!editable} onClick={onGeneralTakeoff}>+ General measured takeoff</button>}</div>
     {mobileColumnHeader('General')}
     {generalLines.filter(line=>!isPriceRoundingLine(line)&&!isUnitBillingLine(line)).map(line=>{
      const ref:QuoteScopeRowRef={kind:'line',id:line.id,sectionId:line.sectionId};
      return row(ref,'General',
       <SmallText label={'General charge description '+line.id} value={line.description} disabled={!editable}
         commit={description=>store.updateLine(quote.id,line.id,{description})}/>,
       line.pricingMode==='quantity-rate'
        ?<SmallInput label={'General charge quantity '+line.id} value={line.quantity}
          disabled={!editable||line.quantitySource?.syncMode==='live'}
          commit={v=>store.updateLine(quote.id,line.id,{quantity:v})}/>
        :line.quantity??1,
       '—','—','—',
       <SmallInput label={'General charge selling total '+line.id} value={line.includeInTotal?quoteLineAmount(line):0}
        disabled={!editable||line.quantitySource?.syncMode==='live'||!line.includeInTotal||line.internalOnlyCost||line.pricingMode==='none'}
        allowNegative={line.kind==='discount'} commit={v=>setChargeTotal(line,v)}/>,
       !line.includeInTotal,()=>setDetail({areaId:null,id:line.id,kind:'line'}),false,
       ()=>deleteRow(ref),line.quantitySource?.syncMode==='live'||line.takeoffSinkId
         ?undefined:()=>duplicateRows([ref]));
     })}
    </div>
   </div>
  </div>
  {detail&&<DetailPopup quote={quote} section={quote.sections.find(s=>s.id===detail.areaId)??null}
   rowRef={{kind:detail.kind,id:detail.id,sectionId:detail.areaId??undefined,edge:detail.edge}}
   piece={detail.kind==='piece'||detail.kind==='splash'
    ?quote.sections.find(s=>s.id===detail.areaId)?.scope?.takeoffPieces?.find(p=>p.id===detail.id):undefined}
   sink={detail.kind==='sink'?quote.sections.find(s=>s.id===detail.areaId)?.scope?.takeoffSinks?.find(p=>p.id===detail.id):undefined}
   line={detail.kind==='line'?quote.lines.find(l=>l.id===detail.id):undefined}
   onDuplicate={()=>duplicateRows([{kind:detail.kind,id:detail.id,sectionId:detail.areaId??undefined,edge:detail.edge}])}
   onDelete={()=>{deleteRow({kind:detail.kind,id:detail.id,sectionId:detail.areaId??undefined,edge:detail.edge});setDetail(null);}}
   onClose={()=>setDetail(null)}/>}
 </section>;
}
