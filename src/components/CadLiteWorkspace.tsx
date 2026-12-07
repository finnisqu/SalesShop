import {useState} from 'react';
import {createPortal} from 'react-dom';
import {CAD_LITE_DEV_URL,cadLiteEmbedAllowed} from '../services/cadLiteWorkspace';
import './cad-lite-workspace.css';

type CadLiteWorkspaceProps={
  active:boolean;
  desktopActions:HTMLDivElement|null;
  mobileActions:HTMLDivElement|null;
};

export function CadLiteWorkspace({active,desktopActions,mobileActions}:CadLiteWorkspaceProps){
  const [frameRevision,setFrameRevision]=useState(0);
  const canEmbed=typeof window!=='undefined'&&
    cadLiteEmbedAllowed(import.meta.env.VITE_CAD_LITE_EMBED_ORIGIN,window.location.origin);
  const embedded=canEmbed&&frameRevision>0;
  // Keep a loaded CAD frame alive across normal SalesShop tab visits.
  // The app shell unmounts this workspace when its access boundary changes.
  if(!active&&!embedded)return null;

  const embedLabel=embedded?'Reload CAD Lite here':'Load CAD Lite here';
  const controls=<div className="ss-cad-lite-actions" role="group" aria-label="CAD Lite Dev controls">
    <a href={CAD_LITE_DEV_URL} target="_blank" rel="noopener noreferrer"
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
      <h1>CAD Lite Dev</h1>
      <p>{canEmbed
        ?'Use the open-in-new-tab button in the header to sign in, then choose Load here. Drawings still use CAD Lite’s own saves.'
        :'Use the open-in-new-tab button in the header to sign in and draw. Drawings still use CAD Lite’s own saves.'}</p>
    </section>}
    {embedded&&<iframe key={frameRevision} className="ss-cad-lite-frame"
      title="CAD Lite Dev" src={CAD_LITE_DEV_URL} referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-downloads" allowFullScreen/>}
  </main>;
}
