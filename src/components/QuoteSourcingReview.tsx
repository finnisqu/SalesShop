import {useState} from 'react';
import type {Quote,QuoteSourcingOffer,QuoteSourcingOption} from '../types/quote';
import {quoteIsCommerciallyEditable} from '../services/quoteIntegrity';
import {measuredAreaCostSf} from '../services/quoteAreaCost';
import {compareSourcingOptions,type QuoteSourcingEdit} from '../services/quoteSourcing';
import {sourcingNeedsRefresh,sourcingState} from '../services/quoteSourcingState';
import {useQuoteStore} from '../store/quoteStore';
import './quote-pricing-scenarios.css';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const quantity=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const costLabel=(value:number|undefined)=>value===undefined?'Unknown':money.format(value);
const methods={domestic:'Domestic slabs','cut-to-size':'Cut-to-size',other:'Other'} as const;
const bases={slab:'Per purchased slab','measured-sf':'Per measured SF',lot:'Fixed supplier lot'} as const;
const numberKeys=['cost','slabSf','yieldPercent','purchaseUnits','freight','tariffPercent','fabricationPerSf'] as const;
type NumberKey=typeof numberKeys[number];
type OfferForm=Omit<QuoteSourcingOffer,NumberKey>&Record<NumberKey,string>;
type OptionForm=Omit<QuoteSourcingOption,'offers'|'targetMarginPercent'>&{offers:OfferForm[];targetMarginPercent:string};

function offerForm(offer?:QuoteSourcingOffer):OfferForm{
 return {
  id:offer?.id??crypto.randomUUID(),supplier:offer?.supplier??'',reference:offer?.reference??'',priceDate:offer?.priceDate??'',
  areaIds:offer?.areaIds??[],basis:offer?.basis??'slab',cost:offer?.cost?.toString()??'',
  slabSf:offer?.slabSf?.toString()??'',yieldPercent:offer?.yieldPercent?.toString()??'',
  purchaseUnits:offer?.purchaseUnits?.toString()??'',freight:offer?.freight?.toString()??'',
  tariffPercent:offer?.tariffPercent?.toString()??'',fabricationPerSf:offer?.fabricationPerSf?.toString()??'',
 };
}

function readOffer(form:OfferForm):QuoteSourcingOffer{
 const {cost,slabSf,yieldPercent,purchaseUnits,freight,tariffPercent,fabricationPerSf,...fields}=form;
 return {...fields,cost:Number(cost),freight:Number(freight),tariffPercent:Number(tariffPercent),
  fabricationPerSf:fabricationPerSf.trim()?Number(fabricationPerSf):undefined,
  ...(fields.basis==='slab'?{slabSf:Number(slabSf),yieldPercent:Number(yieldPercent),
   purchaseUnits:purchaseUnits.trim()?Number(purchaseUnits):undefined}:{})};
}

export function QuoteSourcingReview({quote}:{quote:Quote}){
 const [open,setOpen]=useState(()=>sourcingNeedsRefresh(quote));
 const state=sourcingState(quote);
 if(quote.documentType==='pricing-schedule'||(!state&&!quoteIsCommerciallyEditable(quote)))return null;
 return <details className="qsr-panel" open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
  <summary>Sourcing alternatives{state?.selected?' · '+state.selected.option.name:''}</summary>
  {open&&<SourcingComparison quote={quote}/>}
 </details>;
}

function SourcingComparison({quote}:{quote:Quote}){
 const [editing,setEditing]=useState<OptionForm>();
 const [message,setMessage]=useState('');
 const state=sourcingState(quote);
 const selected=state?.selected;
 const editable=quoteIsCommerciallyEditable(quote);
 const stale=sourcingNeedsRefresh(quote);
 const comparison=compareSourcingOptions(quote);
 const areas=quote.sections.filter(area=>measuredAreaCostSf(area)>0);
 const begin=(option?:QuoteSourcingOption)=>{
  setMessage('');
  setEditing({id:option?.id??crypto.randomUUID(),name:option?.name??'',method:option?.method??'domestic',
   targetMarginPercent:option?.targetMarginPercent?.toString()??'30',
   offers:option?.offers.map(offerForm)??[offerForm()]});
 };
 const write=(edit:QuoteSourcingEdit)=>{
  const saved=useQuoteStore.getState().saveQuoteSourcing(quote.id,edit,quote);
  if(saved){setEditing(undefined);setMessage('Saved.');}
  else setMessage('The change could not be saved. Check the inputs and confirm the quote is still editable.');
 };
 const patchOffer=(id:string,patch:Partial<OfferForm>)=>{
  if(editing)setEditing({...editing,offers:editing.offers.map(offer=>offer.id===id?{...offer,...patch}:offer)});
 };
 const selectedEstimate=selected?comparison.options.find(row=>row.option.id===selected.option.id):undefined;
 const selectedInputsChanged=selectedEstimate!==undefined&&
  selectedEstimate.option!==selected?.option&&JSON.stringify(selectedEstimate.option)!==JSON.stringify(selected?.option);
 return <>
  <p className="qsr-note">Each option assigns the same measured Areas to dated supplier offers. Applying an option sets private costs and replaces existing private freight and tariff costs on categorized lines. Selling prices stay as quoted.</p>
  {selected&&<p className={stale?'qsr-warning':'qsr-note'}>
   Applied supplier option {selected.option.name}. {stale?'Takeoff geometry changed. Reapply an option or use the original estimate before issuing.':
    selectedInputsChanged?'The applied costs still use the captured offer. Apply again to use the saved edits.':''}
  </p>}
  <div className="qsr-table-scroll"><table>
   <thead><tr><th scope="col">Option</th><th scope="col">Known cost</th><th scope="col">Margin at quoted price</th>
    <th scope="col">Target sell before tax</th>{editable&&<th scope="col">Actions</th>}</tr></thead>
   <tbody>
    <tr><th scope="row">Original estimate</th><td>{money.format(comparison.baseline.knownCost)}{comparison.baseline.complete?'':' · incomplete'}</td>
     <td>{comparison.baseline.marginPercent===undefined?'—':comparison.baseline.marginPercent.toFixed(1)+'%'}</td><td>—</td>
     {editable&&<td>{selected&&<button type="button" onClick={()=>write({kind:'original'})}>Use original estimate</button>}</td>}
    </tr>
    {comparison.options.map(row=><tr key={row.option.id}>
     <th scope="row">{row.option.name} · {methods[row.option.method]}</th>
     <td>{row.estimate?<>{money.format(row.estimate.knownCost)}{row.estimate.complete?'':' · incomplete'}
      <small className="qsr-note">Material {costLabel(row.estimate.material)} · Freight {costLabel(row.freight)} · Tariff {costLabel(row.tariff)}</small>
     </>:row.reason}</td>
     <td>{row.estimate?.marginPercent===undefined?'—':row.estimate.marginPercent.toFixed(1)+'%'}</td>
     <td>{costLabel(row.targetSell)}</td>
     {editable&&<td><button type="button" onClick={()=>begin(row.option)}>Edit</button>
      <button type="button" disabled={!row.estimate} onClick={()=>write({kind:'select',id:row.option.id})}>
       {selected?.option.id===row.option.id?'Reapply':'Apply'}
      </button>
      {selected?.option.id!==row.option.id&&<button type="button" onClick={()=>write({kind:'remove',id:row.option.id})}>Remove</button>}
     </td>}
    </tr>)}
   </tbody>
  </table></div>
  {editable&&!editing&&<button type="button" onClick={()=>begin()}>Add sourcing option</button>}
  {editable&&editing&&<form aria-label="Sourcing option" onSubmit={event=>{
   event.preventDefault();
   write({kind:'save',option:{...editing,targetMarginPercent:Number(editing.targetMarginPercent),offers:editing.offers.map(readOffer)}});
  }}>
   <div className="qsr-inputs">
    <label>Option name<input required maxLength={100} value={editing.name} onChange={event=>setEditing({...editing,name:event.target.value})}/></label>
    <label>Sourcing method<select value={editing.method} onChange={event=>setEditing({...editing,method:event.target.value as OptionForm['method']})}>
     {Object.entries(methods).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Target margin (%)<input required type="number" min="0" max="95" step="any" value={editing.targetMarginPercent}
     onChange={event=>setEditing({...editing,targetMarginPercent:event.target.value})}/></label>
   </div>
   {editing.offers.map((offer,index)=>{
    const reserved=new Set(editing.offers.filter(other=>other.id!==offer.id).flatMap(other=>other.areaIds));
    const numbers:{key:NumberKey;label:string;optional?:boolean;min?:number;max?:number}[]=[
     {key:'cost',label:bases[offer.basis]+' cost'},
     ...(offer.basis==='slab'?[{key:'slabSf' as const,label:'SF per slab',min:.01},{key:'yieldPercent' as const,label:'Usable yield (%)',min:.01,max:100},
      {key:'purchaseUnits' as const,label:'Purchased slab units override',min:.01,max:100000,optional:true}]:[]),
     {key:'freight',label:'Freight for this offer'},{key:'tariffPercent',label:'Tariff on material (%)',max:100},
     {key:'fabricationPerSf',label:'Fabrication per measured SF override',optional:true},
    ];
    return <fieldset key={offer.id}>
     <legend>Supplier offer {index+1}</legend>
     <div className="qsr-inputs">
      <label>Supplier<input required maxLength={120} value={offer.supplier} onChange={event=>patchOffer(offer.id,{supplier:event.target.value})}/></label>
      <label>Supplier quote reference<input required maxLength={150} value={offer.reference} onChange={event=>patchOffer(offer.id,{reference:event.target.value})}/></label>
      <label>Price date<input required type="date" value={offer.priceDate} onChange={event=>patchOffer(offer.id,{priceDate:event.target.value})}/></label>
      <label>Material cost basis<select value={offer.basis} onChange={event=>patchOffer(offer.id,{basis:event.target.value as OfferForm['basis'],cost:''})}>
       {Object.entries(bases).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      {numbers.map(({key,label,optional,min,max})=><label key={key}>{label}
       <input required={!optional} type="number" step="any" min={min??0} max={max??100000000}
        value={offer[key]} onChange={event=>patchOffer(offer.id,{[key]:event.target.value})}/>
      </label>)}
     </div>
     <fieldset><legend>Areas covered</legend>
      {areas.map(area=><label key={area.id}>
       <input type="checkbox" checked={offer.areaIds.includes(area.id)} disabled={reserved.has(area.id)} onChange={event=>{
        patchOffer(offer.id,{areaIds:event.target.checked?[...offer.areaIds,area.id]:offer.areaIds.filter(id=>id!==area.id)});
       }}/>{area.title||'Unnamed Area'} · {quantity.format(measuredAreaCostSf(area))} SF
      </label>)}
      <button type="button" onClick={()=>patchOffer(offer.id,{areaIds:areas.filter(area=>!reserved.has(area.id)).map(area=>area.id)})}>Select available Areas</button>
     </fieldset>
     {editing.offers.length>1&&<button type="button" onClick={()=>setEditing({...editing,offers:editing.offers.filter(other=>other.id!==offer.id)})}>Remove supplier offer</button>}
    </fieldset>;
   })}
   <button type="button" disabled={editing.offers.length>=50} onClick={()=>setEditing({...editing,offers:[...editing.offers,offerForm()]})}>Add supplier offer</button>
   <button type="submit">Save option</button>
   <button type="button" onClick={()=>{setEditing(undefined);setMessage('');}}>Cancel</button>
  </form>}
  {message&&<p role="status">{message}</p>}
 </>;
}
