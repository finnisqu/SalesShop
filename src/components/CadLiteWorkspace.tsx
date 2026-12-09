import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {CAD_LITE_DEV_URL,SALES_SHOP_MAIN_ORIGIN,cadLiteEmbedAllowed,cadLiteWorkspaceTarget} from '../services/cadLiteWorkspace';
import {CadLiteTransferDialog} from './CadLiteTransferDialog';
import {SALES_SHOP_ORIGINS,TAKEOFF_INIT,TAKEOFF_REQUEST,TAKEOFF_SEAM_INIT,TAKEOFF_SEAM_REQUEST,isCadTakeoffReady,
 parseCadTakeoffTransfer,trustedCadSource,type CadTakeoffTransfer} from '../services/cadLiteTakeoffBridge';
import {cadTakeoffEditScope} from '../services/cadLiteTakeoffImport';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {useAuthStore} from '../store/authStore';
import {useRolePerspectiveStore} from '../store/rolePerspectiveStore';
import {useQuoteStore} from '../store/quoteStore';
import {useNavigationStore} from '../store/navigationStore';
import type {Quote} from '../types/quote';
import './cad-lite-workspace.css';

// No preview code or synthetic drawings in production builds.
const RevisionDemo = import.meta.env.DEV && import.meta.env.VITE_SALES_SHOP_LOCAL_QC === '1'
  ? lazy(() => import('./CadLiteRevisionPreviewDemo')) : null;

function ownQuoteScope(auth:ReturnType<typeof useAuthStore.getState>,ownerUserId:string|undefined){
 return cadTakeoffEditScope({mode:auth.mode,ready:auth.ready,userId:auth.user?.id,organizationId:auth.organizationId,
  ownerUserId,teamRole:auth.teamRole,teamDepartment:auth.teamDepartment});
}
function destinationAllowed(quote:Quote,scope:string){
 return quote.documentType!=='pricing-schedule'&&quoteIsCommerciallyEditable(quote)&&
  ownQuoteScope(useAuthStore.getState(),quote.ownerUserId)===scope;
}
function currentScope(){
 const auth=useAuthStore.getState();
 return useRolePerspectiveStore.getState().activePerspective?null:ownQuoteScope(auth,auth.user?.id);
}

type CadLiteWorkspaceProps={
  active:boolean;
  desktopActions:HTMLDivElement|null;
  mobileActions:HTMLDivElement|null;
};

export function CadLiteWorkspace({active,desktopActions,mobileActions}:CadLiteWorkspaceProps){
  const [frameRevision,setFrameRevision]=useState(0);
  const parentOrigin=typeof window==='undefined'?'':window.location.origin;
  const target=cadLiteWorkspaceTarget(parentOrigin);
  const canEmbed=cadLiteEmbedAllowed(import.meta.env.VITE_CAD_LITE_EMBED_ORIGIN,parentOrigin);
  const embedded=canEmbed&&frameRevision>0;
  const frame=useRef<HTMLIFrameElement|null>(null);
  const rolePreview=useRolePerspectiveStore(s=>!!s.activePerspective);
  const authScope=useAuthStore(auth=>ownQuoteScope(auth,auth.user?.id));
  const scope=rolePreview?null:authScope;
  const quotes=useQuoteStore(s=>s.quotes);
  const hydrated=useQuoteStore(s=>s.hydrated);
  const [pending,setPending]=useState<{transfer:CadTakeoffTransfer;scope:string}|null>(null);
  const [transferError,setTransferError]=useState('');
  const seen=useRef(new Set<string>());
  const waiting=useRef(false);
  const bridgeReady=!!(active&&embedded&&scope&&SALES_SHOP_ORIGINS.some(o=>o===parentOrigin));
  function init(){
    if(!bridgeReady||currentScope()!==scope)return;
    const child=frame.current?.contentWindow;
    child?.postMessage({type:TAKEOFF_INIT},target.origin);
    child?.postMessage({type:TAKEOFF_SEAM_INIT},target.origin);
  }
  function close(){
    waiting.current=false;
    setPending(null);
  }
  useEffect(()=>{
    close();setTransferError('');seen.current.clear();
    if(!bridgeReady||!scope)return;
    // Both the real frame WindowProxy and exact origin must match. A ready
    // message contains no project data. Nothing is added on receipt.
    const receive=(event:MessageEvent)=>{
      if(!trustedCadSource(event,frame.current?.contentWindow??null,target.origin)||currentScope()!==scope)return;
      if(isCadTakeoffReady(event.data)){init();return;}
      if(!event.data||(event.data.type!==TAKEOFF_REQUEST&&event.data.type!==TAKEOFF_SEAM_REQUEST)||waiting.current)return;
      try{
        const transfer=parseCadTakeoffTransfer(event.data);
        if(seen.current.has(transfer.requestId))return;
        if(seen.current.size>=1000){setTransferError('Reload CAD Lite before sending more drawings.');return;}
        useQuoteStore.getState().hydrate();
        if(!useQuoteStore.getState().hydrated||currentScope()!==scope)return;
        seen.current.add(transfer.requestId);
        waiting.current=true;
        setTransferError('');
        setPending({transfer,scope});
      }catch(error){setTransferError(error instanceof Error?error.message:'Could not review CAD Lite drawing.');}
    };
    window.addEventListener('message',receive);
    // Existing frame when returning from another SalesShop tab.
    init();
    return ()=>window.removeEventListener('message',receive);
  },[bridgeReady,scope,frameRevision,target.origin]);
  const review=bridgeReady&&pending?.scope===scope?pending.transfer:null;
  function applyTransfer(quoteId:string|null,acknowledgeMatches:boolean):string|undefined{
    if(!review||!scope||currentScope()!==scope||review.unsupportedCount||!waiting.current)
      return 'This SalesShop workspace is no longer editable.';
    const state=useQuoteStore.getState();
    if(!state.hydrated)return 'Your quotes have not loaded.';
    const groups=review.preview.groups.filter(g=>!g.blocked);
    if(!groups.length)return 'No supported Areas to import.';
    let id=quoteId;
    if(id){
      const live=state.quotes.find(q=>q.id===id);
      if(!live||!destinationAllowed(live,scope))return 'This quote is no longer editable.';
      if(state.importCadTakeoffAreas(id,groups,acknowledgeMatches)!==groups.length)
        return 'No Areas were added. Review the current quote.';
    }else{
      id=state.createCadTakeoffQuote(review.preview.projectName,groups);
      if(!id)return 'Draft was not created. Review the current workspace.';
    }
    close();
    useNavigationStore.getState().openQuote(id);
  }
  // Keep a loaded CAD frame alive across normal SalesShop tab visits.
  // The app shell unmounts this workspace when its access boundary changes.
  if(!active&&!embedded)return null;

  const embedLabel=embedded?'Reload CAD Lite here':'Load CAD Lite here';
  const controls=<div className="ss-cad-lite-actions" role="group" aria-label={target.label+" controls"}>
    <a href={target.url} target="_blank" rel="noopener noreferrer"
      aria-label="Open CAD Lite in new tab" title="Open CAD Lite in new tab">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/></svg>
      <span>Open CAD</span>
    </a>
    {canEmbed&&<button type="button" aria-label={embedLabel} title={embedLabel} onClick={()=>{
      if(!embedded||window.confirm('Reload CAD Lite here? Save any unsaved drawing changes first.')){
        setFrameRevision(value=>value+1);
      }
    }}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{embedded
        ?<path d="M20 4v6h-6m5.5 0a8 8 0 1 0 0 5"/>
        :<path d="M4 5h16v14H4zm4 7h8m-4-4v8"/>}</svg>
      <span>{embedded?'Reload':'Load here'}</span>
    </button>}
  </div>;

  return <main className="ss-cad-lite-workspace" hidden={!active} aria-label="CAD Lite">
    {active&&desktopActions&&createPortal(controls,desktopActions)}
    {active&&mobileActions&&createPortal(controls,mobileActions)}
    {!embedded&&<section className="ss-cad-lite-intro" aria-label="CAD Lite access">
      <h1>{target.label}</h1>
      <p>{canEmbed
        ?'Use the open-in-new-tab button in the header to sign in, then choose Load here. Drawings still use CAD Lite’s own saves.'
        :'Use the open-in-new-tab button in the header to sign in and draw. Drawings still use CAD Lite’s own saves.'}</p>
      {parentOrigin===SALES_SHOP_MAIN_ORIGIN&&<p>Drawings saved in DEV don’t move automatically. <a href={CAD_LITE_DEV_URL} target="_blank" rel="noopener noreferrer">Open DEV to export an older drawing</a>, then import it here.</p>}
    </section>}
    {active&&!embedded&&scope==='local'&&parentOrigin.startsWith('http://127.0.0.1:')&&RevisionDemo&&
      <Suspense fallback={null}><RevisionDemo/></Suspense>}
    {active&&transferError&&<p role="alert" className="cad-lite-import-error">{transferError}</p>}
    {review&&hydrated&&scope&&<CadLiteTransferDialog key={review.requestId} transfer={review}
      drafts={quotes.filter(q=>destinationAllowed(q,scope))}
      onClose={close} onApply={applyTransfer}/>}
    {embedded&&<iframe ref={frame} onLoad={init} key={frameRevision} className="ss-cad-lite-frame"
      title={target.label} src={target.url} referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-downloads" allowFullScreen/>}
  </main>;
}
