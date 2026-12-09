import {sourcingReplacesProjectCost} from '../services/quoteSourcingState';
import {allocateProjectCostsBySf,projectCostAllocationPreview,projectCostLines} from '../services/quoteProjectCostProjection';
import {useState} from 'react';
import type {Quote,QuoteLine,ProjectCostMetadata} from '../types/quote';
import {summarizeQuoteInternalPricing} from '../services/quoteInternalPricing';
import {isLinkedProjectCostBasis,isPercentProjectCostBasis,projectCostAllocationAreaIds,projectCostBases,projectCostCategories,projectCostMetadata} from '../services/quoteProjectCosts';
import {isGeneralTakeoffSection} from '../services/quoteCustomerPresentation';
import {useQuoteStore} from '../store/quoteStore';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const display=(cost:number|undefined)=>cost===undefined?'Unknown':money.format(cost);
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const optionalNumber=(value:string)=>value.trim()?Number(value):undefined;

type Form=Omit<ProjectCostMetadata,'allocation'>&{name:string;quantity:string;cost:string;
 allocationMode:'general'|'sf'|'weighted';weights:Record<string,string>};
type Edit={lineId?:string;expected:Quote;form:Form};

export function QuoteProjectCostLedger({quote,editable}:{quote:Quote;editable:boolean}){
 const [edit,setEdit]=useState<Edit>();
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const entries=quote.lines.flatMap(line=>{
  const metadata=projectCostMetadata(line);
  return metadata?[{line,metadata}]:[];
 });
 const resolved=projectCostLines(quote,entries.map(entry=>entry.line));
 const summary=summarizeQuoteInternalPricing(resolved);
 const quantities=new Map(resolved.map(line=>[line.id,line.quantity]));
 const allocations=entries.length?allocateProjectCostsBySf(quote,summary.knownInternalCost):[];
 const linkedEdit=isLinkedProjectCostBasis(edit?.form.basis);
 const areas=quote.sections.filter(area=>!isGeneralTakeoffSection(area));
 const upstream=entries.filter(({line,metadata})=>line.id!==edit?.lineId&&line.includeInTotal&&metadata.basis!=='ledger-percent');
 const basisLabel=(line:QuoteLine,basis:ProjectCostMetadata['basis'])=>{
  const quantity=quantities.get(line.id);
  if(basis==='flat')return projectCostBases.flat;
  if(isPercentProjectCostBasis(basis))return (line.unitCost===undefined?'—':number.format(line.unitCost)+'%')+
   ' × '+display(quantity)+' · '+projectCostBases[basis].replace('% of ','');
  if(isLinkedProjectCostBasis(basis))return display(line.unitCost)+' × '+(quantity===undefined?'unknown':number.format(quantity))+' '+projectCostBases[basis];
  return (quantity??'—')+' × '+display(line.unitCost)+' / '+projectCostBases[basis];
 };
 const amounts=new Map(summary.lines.map(line=>[line.lineId,line.internalCost]));
 const begin=(line?:QuoteLine)=>{
  const metadata=line&&projectCostMetadata(line);
  const allocation=metadata?.allocation;
  const weights=allocation?.mode==='weighted'
   ?Object.fromEntries(allocation.weights.map(row=>[row.areaId,String(row.weight)]))
   :Object.fromEntries((allocation?projectCostAllocationAreaIds(allocation):[]).map(id=>[id,'1']));
  const cost=metadata?.basis==='flat'?line?.internalCost:line?.unitCost;
  setError('');setMessage('');
  setEdit({lineId:line?.id,expected:quote,form:{
   name:line?.description??'',category:metadata?.category??'freight',basis:metadata?.basis??'flat',
   status:metadata?.status??'estimated',quantity:line?.quantity?.toString()??'',cost:cost?.toString()??'',
   baseLineIds:metadata?.baseLineIds??[],allocationMode:allocation?.mode??'general',weights,
  }});
 };
 const patch=(change:Partial<Form>)=>{
  if(edit)setEdit({...edit,form:{...edit.form,...change}});
  setError('');
 };
 const save=(remove=false)=>{
  if(!edit||!editable)return;
  const {form}=edit;
  const selected=areas.filter(area=>Object.hasOwn(form.weights,area.id));
  const allocation=form.allocationMode==='sf'?{mode:'sf' as const,areaIds:selected.map(area=>area.id)}:
   form.allocationMode==='weighted'?{mode:'weighted' as const,weights:selected.map(area=>({
    areaId:area.id,weight:Number(form.weights[area.id]),
   }))}:undefined;
  const input=remove?null:{...form,allocation,quantity:optionalNumber(form.quantity),cost:optionalNumber(form.cost)};
  if(!useQuoteStore.getState().saveProjectCost(quote.id,edit.lineId,input,edit.expected)){
   setError(edit.expected!==quote?'The quote changed. Reopen this cost to edit the latest values.':
    'Check the name, amounts, and selected costs or Areas. Confirmed costs need a complete amount.');
   return;
  }
  setEdit(undefined);setError('');setMessage(remove?'Cost removed.':'Cost saved.');
 };
 return <details className="qrc-area">
  <summary>Project cost ledger · {money.format(summary.knownInternalCost)} known</summary>
  <p>Private costs that apply to the whole quote. Enter quantities or link a cost to measured project SF or measured material buying. Missing inputs stay unknown.</p>
  {entries.length>0&&<div className="qsr-table-scroll"><table>
   <thead><tr><th scope="col">Cost</th><th scope="col">Basis</th><th scope="col">Status</th><th scope="col">Total</th>{editable&&<th scope="col">Edit</th>}</tr></thead>
   <tbody>{entries.map(({line,metadata})=>{
    const replaced=sourcingReplacesProjectCost(quote,line);
    const allocation=projectCostAllocationPreview(quote,line,amounts.get(line.id));
    return <tr key={line.id}>
    <th scope="row">{line.description}<small> · {projectCostCategories[metadata.category]}</small></th>
    <td>{basisLabel(line,metadata.basis)}</td>
    <td>{replaced?'Replaced by supplier option':!line.includeInTotal?'Excluded':metadata.status==='confirmed'?'Confirmed':'Estimated'}</td>
    <td>{line.includeInTotal&&!replaced?display(amounts.get(line.id)):'—'}
     {line.includeInTotal&&!replaced&&metadata.allocation&&<details>
      <summary>Area allocation</summary>
      {allocation.reason?<small>{allocation.reason}</small>:<dl>{allocation.shares.map(share=><div key={share.areaId}>
       <dt>{share.label||'Unnamed Area'}</dt><dd>{money.format(share.amount)}</dd>
      </div>)}</dl>}
     </details>}
    </td>
    {editable&&<td><button type="button" aria-label={'Edit project cost '+line.description} onClick={()=>begin(line)}>Edit</button></td>}
   </tr>;
   })}</tbody>
  </table></div>}
  {allocations.length>0&&summary.costedLineCount>0&&<details>
   <summary>Preview all costs by measured SF</summary>
   <p>Shows how the known ledger subtotal would split by measured SF. Saved allocations appear on the individual costs.</p>
   <dl>{allocations.map(area=><div key={area.areaId}>
    <dt>{area.label||'Unnamed Area'} · {number.format(area.sf)} SF</dt><dd>{money.format(area.amount)}</dd>
   </div>)}</dl>
  </details>}
  {editable&&(!edit?<button type="button" onClick={()=>begin()}>Add project cost</button>:
   <form aria-label="Project cost" onSubmit={event=>{event.preventDefault();save();}}>
    <div className="qrc-fields">
     <label>Cost name<input required maxLength={150} value={edit.form.name} onChange={event=>patch({name:event.target.value})}/></label>
     <label>Category<select value={edit.form.category} onChange={event=>patch({category:event.target.value as Form['category']})}>
      {Object.entries(projectCostCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}
     </select></label>
     <label>Basis<select value={edit.form.basis} onChange={event=>{
      const basis=event.target.value as Form['basis'];
      patch({basis,cost:'',...(isLinkedProjectCostBasis(basis)?{status:'estimated' as const}:{})});
     }}>
      {Object.entries(projectCostBases).map(([key,label])=><option key={key} value={key}>{label}</option>)}
     </select></label>
     {edit.form.basis!=='flat'&&!linkedEdit&&<label>Quantity<input type="number" min="0" step="any" value={edit.form.quantity}
      onChange={event=>patch({quantity:event.target.value})}/></label>}
     <label>{edit.form.basis==='flat'?'Amount':isPercentProjectCostBasis(edit.form.basis)?'Percent of cost basis':'Cost per unit'}<input type="number" min="0" max={isPercentProjectCostBasis(edit.form.basis)?100:undefined} step="any" value={edit.form.cost}
      onChange={event=>patch({cost:event.target.value})}/></label>
     <label>Status<select disabled={linkedEdit} value={edit.form.status} onChange={event=>patch({status:event.target.value as Form['status']})}>
      <option value="estimated">Estimated</option><option value="confirmed">Confirmed</option>
     </select></label>
    </div>
    {edit.form.basis==='ledger-percent'&&<fieldset>
     <legend>Upstream costs</legend>
     {upstream.map(({line})=><label key={line.id}>
      <input type="checkbox" checked={edit.form.baseLineIds?.includes(line.id)??false} onChange={event=>{
       const checked=edit.form.baseLineIds??[];
       patch({baseLineIds:event.target.checked?[...checked,line.id]:checked.filter(id=>id!==line.id)});
      }}/>{line.description}
     </label>)}
     {!upstream.length&&<p>Add an upstream cost to use this basis.</p>}
     {edit.form.baseLineIds?.some(id=>!upstream.some(({line})=>line.id===id))&&
      <button type="button" onClick={()=>patch({baseLineIds:edit.form.baseLineIds?.filter(id=>upstream.some(({line})=>line.id===id))})}>Clear unavailable costs</button>}
    </fieldset>}
    <label>Allocate cost<select value={edit.form.allocationMode} onChange={event=>patch({allocationMode:event.target.value as Form['allocationMode']})}>
     <option value="general">Keep under General</option><option value="sf">Selected Areas by measured SF</option>
     <option value="weighted">Selected Areas by custom weights</option>
    </select></label>
    {edit.form.allocationMode!=='general'&&<fieldset><legend>Allocation Areas</legend>
     {areas.map(area=>{
      const checked=Object.hasOwn(edit.form.weights,area.id);
      return <div key={area.id}>
       <label><input type="checkbox" checked={checked} onChange={event=>{
        const weights={...edit.form.weights};
        if(event.target.checked)weights[area.id]='1';else delete weights[area.id];
        patch({weights});
       }}/>{area.title||'Unnamed Area'}</label>
       {checked&&edit.form.allocationMode==='weighted'&&<label>
        Weight for {area.title||'Unnamed Area'}<input type="number" min="0" step="any" required
         value={edit.form.weights[area.id]} onChange={event=>patch({weights:{...edit.form.weights,[area.id]:event.target.value}})}/>
       </label>}
      </div>;
     })}
     {!areas.length&&<p>Add an Area before allocating this cost.</p>}
    </fieldset>}
    {error&&<p role="alert">{error}</p>}
    <div className="qrc-actions">
     <button type="submit">Save cost</button>
     <button type="button" onClick={()=>{setEdit(undefined);setError('');}}>Cancel</button>
     {edit.lineId&&<button type="button" onClick={()=>save(true)}>Remove cost</button>}
    </div>
   </form>)}
  {message&&<p role="status">{message}</p>}
 </details>;
}
