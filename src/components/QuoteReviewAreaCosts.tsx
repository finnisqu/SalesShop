import {useState} from 'react';
import {MaterialBuyingEvidence} from './MaterialBuyingEvidence';
import type {Quote,QuoteSection} from '../types/quote';
import {projectAreaCost} from '../services/quoteAreaCost';
import {quoteEstimateOverview} from '../services/quoteEstimateOverview';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {isGeneralTakeoffSection} from '../services/quoteCustomerPresentation';
import {reviewCostFields,type ReviewCostEdit,type ReviewCostField} from '../services/quoteReviewCostEditing';
import {useQuoteStore} from '../store/quoteStore';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const percent=new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:2});
const squareFeet=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const display=(value:number|undefined)=>value===undefined?'Not set':money.format(value);
type Editing={areaId:string|null;before:Quote;values:Record<string,string>};
type Saved={after:Quote;entry:Quote};
const groups:ReviewCostField['group'][]=['Core costs','Slab & production overrides','Charged sinks','Other priced work'];

export function QuoteReviewAreaCosts({quote,areaId}:{quote:Quote;areaId?:string|null}){
 return <ReviewAreaCosts quote={quote} areaId={areaId} key={quote.id+':'+String(areaId)}/>;
}
function ReviewAreaCosts({quote,areaId}:{quote:Quote;areaId?:string|null}){
 const [editing,setEditing]=useState<Editing|null>(null);
 const [saved,setSaved]=useState<Saved|null>(null);
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const undoEntry=useQuoteStore(s=>s.undoStacks[quote.id]?.at(-1));
 const editable=quoteIsCommerciallyEditable(quote)&&quote.documentType!=='pricing-schedule';
 const areas=quote.sections.filter(area=>!isGeneralTakeoffSection(area)&&(areaId===undefined||area.id===areaId));
 const estimate=quoteEstimateOverview(quote);
 const general=estimate.rows.find(row=>row.areaId===null);
 const filedGeneral=reviewCostFields(quote,null);
 const open=(areaId:string|null)=>{
  setError('');setMessage('');setSaved(null);
  setEditing({areaId,before:quote,values:Object.fromEntries(reviewCostFields(quote,areaId)
   .map(field=>[field.key,field.value===undefined?'':String(field.value)]))});
 };
 const save=()=>{
  if(!editing||!editable)return;
  const edits:ReviewCostEdit[]=[];
  for(const field of reviewCostFields(editing.before,editing.areaId)){
   const raw=editing.values[field.key]?.trim()??'';
   const value=raw?Number(raw):undefined;
   if(value!==undefined&&(!Number.isFinite(value)||value<0||
      (field.key==='scope:slabPurchaseQuantityOverride'&&value<=0))){
    setError('Enter a valid nonnegative cost or leave it blank. Purchased slab counts must be greater than zero.');return;
   }
   if(value!==field.value)edits.push({key:field.key,value});
  }
  if(!edits.length){setEditing(null);return;}
  if(!useQuoteStore.getState().saveReviewCostEdits(quote.id,editing.areaId,edits,editing.before)){
   setError('No costs were saved. Reopen the editor to check the current quote and your access.');return;
  }
  const state=useQuoteStore.getState(),after=state.quotes.find(q=>q.id===quote.id),entry=state.undoStacks[quote.id]?.at(-1);
  if(after&&entry&&after!==editing.before)setSaved({after,entry});
  setEditing(null);setError('');setMessage('Costs saved. Selling prices did not change.');
 };
 const row=(area:QuoteSection|null)=>{
  const id=area?.id??null,name=area?.title||'General charges';
  const projection=area?projectAreaCost(quote,area):undefined;
  const buyingReference=area?.scope?.takeoffMaterialReference;
  const snapshot=buyingReference?.snapshot;
  const variant=[snapshot?.thickness,snapshot?.finish,snapshot?.formatName].filter(Boolean).join(' · ');
  const profitability=estimate.rows.find(row=>row.areaId===id);
  const openThis=!!editing&&editing.areaId===id;
  const fields=openThis&&editing?reviewCostFields(editing.before,id):[];
  const entries=projection?[
   ['Material',display(profitability?.measuredSf?projection.materialCost:profitability?.material)],['Shop',display(profitability?.measuredSf?projection.shopCost:profitability?.shop)],
   ['Install',display(profitability?.measuredSf?projection.installCost:profitability?.install)],['Sinks',projection.costCoverage.sinks?display(projection.sinkCost):'Incomplete'],
   ['Other',projection.costCoverage.other?display(projection.otherCost):'Incomplete'],
   ['Known cost',display(profitability?.knownCost)],['Margin',profitability?.marginPercent===undefined?'Incomplete':profitability.marginPercent.toFixed(1)+'%'],
  ]:[['Known cost',display(general?.knownCost)],['Cost status',general?.complete?'Costed':'Incomplete']];
  return <article className="qrc-area" key={id??'general'}>
   <header><div><strong>{name}</strong>{projection&&<small>{projection.measuredSf.toFixed(2)} measured SF</small>}</div>
    {editable&&<button type="button" aria-label={'Edit costs for '+name} aria-expanded={openThis}
     onClick={()=>openThis?setEditing(null):open(id)}>{openThis?'Close editor':'Edit costs'}</button>}
   </header>
   <dl>{entries.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
   {projection && (projection.purchasedSf !== undefined || projection.effectiveMaterialCostPerSf !== undefined || buyingReference) &&
    <details>
     <summary>Material purchasing</summary>
     {snapshot && <p>{[snapshot.supplier,snapshot.materialName,variant||snapshot.variantLabel,
      snapshot.lengthIn&&snapshot.widthIn?`${snapshot.lengthIn} × ${snapshot.widthIn} in`:undefined,
      snapshot.purchaseOptionLabel].filter(Boolean).join(' · ')}</p>}
     {buyingReference && <MaterialBuyingEvidence reference={buyingReference} compact/>}
     {projection.purchasePoolLabel && <small>Share allocated from {projection.purchasePoolLabel}</small>}
     <dl>
      <div><dt>Purchased SF</dt><dd>{projection.purchasedSf===undefined?'Not set':squareFeet.format(projection.purchasedSf)}</dd></div>
      <div><dt>Assumed yield</dt><dd>{percent.format(projection.assumedPurchaseYield)}</dd></div>
      <div><dt>Measured ÷ purchased SF</dt><dd>{projection.resultingYield===undefined?'Not set':percent.format(projection.resultingYield)}</dd></div>
      <div><dt>Material cost per measured SF</dt><dd>{display(projection.effectiveMaterialCostPerSf)}</dd></div>
     </dl>
    </details>}
   {openThis&&editing&&<form aria-label={'Costs for '+name} onSubmit={event=>{event.preventDefault();save();}}>
    {groups.map(group=>{
     const showing=fields.filter(f=>f.group===group);
     if(!showing.length)return null;
     const inputs=<div className="qrc-fields">{showing.map(field=><label key={field.key}>{field.label}
      <input type="number" min="0" step=".01" inputMode="decimal" placeholder={field.placeholder??'Not set'}
       value={editing.values[field.key]??''} onChange={event=>{
        const text=event.target.value;setEditing(x=>x?{...x,values:{...x.values,[field.key]:text}}:x);setError('');
       }}/></label>)}</div>;
     return group==='Slab & production overrides'?<details key={group}
      open={showing.some(f=>f.value!==undefined)||undefined}><summary>{group}</summary>{inputs}</details>:
      <div key={group}><small>{group}</small>{inputs}</div>;
    })}
    <p>Blank removes the override or uses a catalog cost where available. Enter 0 only when there is no cost.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="qrc-actions"><button type="button" onClick={()=>setEditing(null)}>Cancel</button>
     <button type="submit" disabled={!editable}>Save costs</button></div>
   </form>}
  </article>;
 };
 return <section className="qrc-review" aria-label="Saved area costs">
  <h4>Saved area costs</h4>
  <p>See what’s entered or missing. Changes here affect internal estimates, not what the customer is quoted.</p>
  {message&&<div className="qrc-actions"><span role="status">{message}</span>
   {editable&&saved?.after===quote&&saved.entry===undoEntry&&<button type="button" onClick={()=>{
    if(useQuoteStore.getState().undoPricingReviewCosts(quote.id,saved.after,saved.entry)){
     setSaved(null);setMessage('Cost edit undone.');
    }
   }}>Undo cost edit</button>}</div>}
  {areas.map(row)}
  {(areaId===undefined||areaId===null)&&!!filedGeneral.length&&row(null)}
 </section>;
}
