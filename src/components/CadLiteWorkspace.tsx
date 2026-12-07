import {useState} from 'react';
import {CAD_LITE_DEV_URL,cadLiteEmbedAllowed} from '../services/cadLiteWorkspace';
import './cad-lite-workspace.css';

export function CadLiteWorkspace({active}:{active:boolean}){
  const [frameRevision,setFrameRevision]=useState(0);
  const canEmbed=typeof window!=='undefined'&&
    cadLiteEmbedAllowed(import.meta.env.VITE_CAD_LITE_EMBED_ORIGIN,window.location.origin);
  const embedded=canEmbed&&frameRevision>0;
  // Keep a loaded CAD frame alive across normal SalesShop tab visits.
  // The app shell unmounts this workspace when its access boundary changes.
  if(!active&&!embedded)return null;
  return <main className="ss-cad-lite-workspace" hidden={!active} aria-labelledby="ss-cad-lite-title">
    <header className="ss-cad-lite-header">
      <div><h1 id="ss-cad-lite-title">CAD Lite</h1><span>Dev workspace</span></div>
      <a className="ss-cad-lite-launch" href={CAD_LITE_DEV_URL} target="_blank" rel="noopener noreferrer">
        Open CAD Lite in new tab
      </a>
    </header>
    <section className="ss-cad-lite-access" aria-label="CAD Lite access">
      <p>{canEmbed
        ?'Sign in to CAD Lite in a new tab first, then load it here. Drawings still use CAD Lite’s own saves.'
        :'CAD Lite opens in its own browser tab for sign-in and drawing. Drawings still use CAD Lite’s own saves.'}</p>
      {canEmbed&&<button type="button" onClick={()=>{
        if(!embedded||window.confirm('Reload CAD Lite here? Save any unsaved drawing changes first.')){
          setFrameRevision(value=>value+1);
        }
      }}>{embedded?'Reload CAD Lite here':'Load CAD Lite here'}</button>}
    </section>
    {embedded&&<iframe key={frameRevision} className="ss-cad-lite-frame"
      title="CAD Lite Dev" src={CAD_LITE_DEV_URL} referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-downloads" allowFullScreen/>}
  </main>;
}
