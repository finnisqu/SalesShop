import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Quote,QuoteChargeCategory,QuoteLineKind,QuoteSection} from '../types/quote';
import {useQuoteStore} from '../store/quoteStore';
import {useOtherCatalogStore} from '../store/otherCatalogStore';
import {createQuoteOtherSnapshot,otherSnapshotLinePatch} from '../services/quoteOtherSnapshot';
import {liveOtherSelection} from '../services/quoteCatalogLiveReselection';
import {applyAreaScopeQuantity,isFixtureMeasurement,isMiterScopeField,QUOTE_AREA_SCOPE_META,type FixtureMeasurement} from '../services/quoteAreaScope';
import {fixtureMeasurements,totalBillableMiterInches,totalBillableMiterLf,totalBillableSplashLf} from '../services/quoteTakeoffsLite';
import {QuoteBetaRateCatalog,rateItemToQuotePatch} from './QuoteBetaRateCatalog';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {useDismissibleLayer} from '../lib/useDismissibleLayer';
import './quote-charge-menu.css';

const categories:[QuoteChargeCategory,string][]=[
 ['product','Custom product'],['specialty','Specialty fabrication'],['freight','Freight'],
 ['tariff','Tariff'],['breakage','Breakage'],
];
const fixtureChargeTypes = {
 sinkCutoutCount: 'Sink cutout',
 faucetDrillingCount: 'Faucet drilling',
 sinkHardwareCount: 'Sink hardware',
} satisfies Record<FixtureMeasurement,string>;
const fixtureFields = Object.keys(fixtureChargeTypes) as FixtureMeasurement[];
const kinds:[QuoteLineKind,string][]=[
 ['allowance','Allowance'],['discount','Discount'],['tax','Tax'],['scope','Scope of work'],
 ['warranty','Warranty'],['note','Customer note'],
];

/** Keep the fast custom-charge action; its adjacent disclosure adds the
 * typed and Catalog-backed choices without switching worksheets. */
export function QuoteChargeMenu({quote,section,onAdded}:{quote:Quote;section?:QuoteSection|null;onAdded?:(id:string)=>void}){
 const [open,setOpen]=useState(false),[find,setFind]=useState(''),[error,setError]=useState('');
 const trigger=useRef<HTMLButtonElement>(null);
 const editable=quoteIsCommerciallyEditable(quote);
 const close=()=>{setOpen(false);setFind('');setError('');trigger.current?.focus();};
 const dialog=useDismissibleLayer<HTMLDivElement>(open,close);
 const items=useOtherCatalogStore(s=>s.items);
 const hydrate=useOtherCatalogStore(s=>s.hydrate);
 useEffect(()=>{if(open)void hydrate();},[open,hydrate]);
 const add=(kind:QuoteLineKind)=>useQuoteStore.getState().addLine(quote.id,kind,section?.id);
 const added=(id:string)=>{if(!id){setError('The quote is no longer editable.');return;}close();onAdded?.(id);};
 const live=()=>useQuoteStore.getState().quotes.find(q=>q.id===quote.id);
 const category=(key:QuoteChargeCategory,label:string)=>{
  const id=useQuoteStore.getState().addCatalogLine(quote.id,'item',{
   sectionId:section?.id,description:label,costCategory:key,pricingMode:key==='product'?'quantity-rate':'direct',
   quantity:key==='product'?1:undefined,unitLabel:key==='product'?'EA':undefined,amount:undefined,rate:undefined,
  });added(id);
 };
 const fixtureTotals = fixtureMeasurements(section?.scope?.takeoffSinks ?? []);
 const linked=(field:'miterInches'|'miterLf'|'splashLf'|FixtureMeasurement)=>{
  const latest=live(),area=latest?.sections.find(s=>s.id===section?.id);
  if(!latest||!area||!quoteIsCommerciallyEditable(latest))return;
  const pieces=area.scope?.takeoffPieces;
  const sinks=area.scope?.takeoffSinks;
  const fixture=isFixtureMeasurement(field);
  if(fixture ? !sinks : !pieces)return;
  const miter = isMiterScopeField(field);
  if(latest.lines.some(l=>l.sectionId===area.id&&l.quantitySource?.syncMode==='live'&&
    (miter ? isMiterScopeField(l.quantitySource.field) : l.quantitySource.field===field))){
   setError('A linked charge already exists for this measurement. Edit that row.');return;
  }
  const measurements = {
   miterInches: totalBillableMiterInches,
   miterLf: totalBillableMiterLf,
   splashLf: totalBillableSplashLf,
  };
  const value = fixture ? fixtureMeasurements(sinks ?? [])[field] : measurements[field](pieces ?? []);
  if(fixture && value === 0)return;
  const source=applyAreaScopeQuantity({...area,scope:{...area.scope,[field]:value}},field);
  if(!source||source.quantity===undefined)return;
  added(useQuoteStore.getState().addCatalogLine(quote.id,'rate',{
   ...source,sectionId:area.id,description:fixture?fixtureChargeTypes[field]:miter?'Mitered edge':'Backsplash labor',
   costCategory:miter?'miter':'specialty',pricingMode:'quantity-rate',
   unitLabel:fixture?'EA':QUOTE_AREA_SCOPE_META[field].unit,rate:undefined,amount:undefined,
  }));
 };
 const search=find.trim().toLowerCase();
 const products=open?items.filter(i=>i.active).flatMap(item=>item.variants.filter(v=>v.active&&
  [item.name,item.brand,item.sku,v.label,v.sku].filter(Boolean).join(' ').toLowerCase().includes(search))
  .map(variant=>({item,variant}))).slice(0,20):[];
 return <span className="qq-charge-actions">
  <button type="button" disabled={!editable} onClick={()=>add('item')}>+ Charge</button>
  <button type="button" className="qq-charge-more" disabled={!editable} ref={trigger} aria-label={'More charge types for '+(section?.title??'General')}
   title="Rate Book, products, linked fabrication & adjustments" aria-expanded={open} onClick={()=>setOpen(!open)}>▾</button>
  {open&&createPortal(<div className="qmb qq-charge-overlay" onPointerDown={e=>{if(e.target===e.currentTarget)close();}}>
   <div className="qq-charge-dialog" ref={dialog} role="dialog" aria-modal="true" aria-label={'Add charge to '+(section?.title??'General')}>
    <header><div><small>{section?.title??'General'}</small><h2>Add charge</h2></div><button type="button" aria-label="Close charge menu" onClick={close}>×</button></header>
    <div className="qq-charge-body">
     <h3>From Catalog</h3>
     <QuoteBetaRateCatalog division={quote.pricingDivision} label="Add a Rate Book charge" disabled={!editable}
      onChoose={item=>{if(item)added(useQuoteStore.getState().addCatalogLine(quote.id,'rate',{
       ...rateItemToQuotePatch(item,quote),sectionId:section?.id,
      }));}}/>
     <details><summary>Product from OTHER Catalog</summary>
      <input type="search" aria-label="Find a Catalog product" placeholder="Search product, SKU…" value={find} onChange={e=>setFind(e.target.value)}/>
      <div className="qq-charge-choices">{products.map(({item,variant})=><button type="button" key={item.id+':'+variant.id} onClick={()=>{
       try{const chosen=liveOtherSelection(useOtherCatalogStore.getState().items,item.id,variant.id);
        added(useQuoteStore.getState().addCatalogLine(quote.id,'item',{
         ...otherSnapshotLinePatch(createQuoteOtherSnapshot(chosen.item,chosen.variant)),sectionId:section?.id,quantity:1,
        }));
       }catch(cause){setError(cause instanceof Error?cause.message:'Product unavailable');}
      }}>{item.name} · {variant.label}</button>)}{!products.length&&<small>No matching active products.</small>}</div>
     </details>
     {Array.isArray(section?.scope?.takeoffPieces)&&<><h3>Linked to takeoffs</h3><div className="qq-charge-choices">
      <button type="button" onClick={()=>linked('miterLf')}>Mitered edge · LF</button>
      <button type="button" onClick={()=>linked('miterInches')}>Mitered edge · IN</button>
      <button type="button" onClick={()=>linked('splashLf')}>Backsplash labor · LF</button>
     </div></>}
     {fixtureFields.some(field=>fixtureTotals[field]>0)&&<><h3>Linked fixture work</h3>
      <div className="qq-charge-choices">
       {fixtureFields.filter(field=>fixtureTotals[field]>0).map(field=>
        <button key={field} type="button" onClick={()=>linked(field)}>{fixtureChargeTypes[field]} · {fixtureTotals[field]} EA</button>)}
      </div></>}
     <h3>Charges &amp; adjustments</h3><div className="qq-charge-choices">
      {categories.map(([key,label])=><button type="button" key={key} onClick={()=>category(key,label)}>{label}</button>)}
      {kinds.slice(0,3).map(([kind,label])=><button type="button" key={kind} onClick={()=>added(add(kind))}>{label}</button>)}
      <button type="button" onClick={()=>added(useQuoteStore.getState().addCatalogLine(quote.id,'item',{
       sectionId:section?.id,description:'Internal cost',pricingMode:'none',internalOnlyCost:true,includeInTotal:true,customerVisible:false,
      }))}>Absorbed internal cost</button>
     </div>
     <h3>Document information</h3><div className="qq-charge-choices">
      {kinds.slice(3).map(([kind,label])=><button type="button" key={kind} onClick={()=>added(add(kind))}>{label}</button>)}
     </div>
     {error&&<p role="alert">{error}</p>}
    </div><footer><button type="button" onClick={close}>Cancel</button></footer>
   </div>
  </div>,document.querySelector('.sales-app')??document.body)}
 </span>;
}
