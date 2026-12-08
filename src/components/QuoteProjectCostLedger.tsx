import {allocateProjectCostsBySf,projectCostLines} from '../services/quoteProjectCostProjection';
import {useState} from 'react';
import type {Quote,QuoteLine,ProjectCostMetadata} from '../types/quote';
import {summarizeQuoteInternalPricing} from '../services/quoteInternalPricing';
import {isLinkedProjectCostBasis,projectCostBases,projectCostCategories,projectCostMetadata} from '../services/quoteProjectCosts';
import {useQuoteStore} from '../store/quoteStore';

const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const display=(cost:number|undefined)=>cost===undefined?'Unknown':money.format(cost);
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const optionalNumber=(value:string)=>value.trim()?Number(value):undefined;

type Form=ProjectCostMetadata&{name:string;quantity:string;cost:string};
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
 const basisLabel=(line:QuoteLine,basis:ProjectCostMetadata['basis'])=>{
  const quantity=quantities.get(line.id);
  if(basis==='flat')return projectCostBases.flat;
  if(basis==='material-percent')return (line.unitCost===undefined?'—':number.format(line.unitCost)+'%')+' × '+display(quantity)+' material buying';
  if(basis==='measured-sf')return display(line.unitCost)+' × '+(quantity===undefined?'unknown':number.format(quantity))+' measured SF';
  return (quantity??'—')+' × '+display(line.unitCost)+' / '+projectCostBases[basis];
 };
 const amounts=new Map(summary.lines.map(line=>[line.lineId,line.internalCost]));
 const begin=(line?:QuoteLine)=>{
  const metadata=line&&projectCostMetadata(line);
  const cost=metadata?.basis==='flat'?line?.internalCost:line?.unitCost;
  setError('');setMessage('');
  setEdit({lineId:line?.id,expected:quote,form:{
   name:line?.description??'',category:metadata?.category??'freight',basis:metadata?.basis??'flat',
   status:metadata?.status??'estimated',quantity:line?.quantity?.toString()??'',cost:cost?.toString()??'',
  }});
 };
 const patch=(change:Partial<Form>)=>{
  if(edit)setEdit({...edit,form:{...edit.form,...change}});
  setError('');
 };
 const save=(remove=false)=>{
  if(!edit||!editable)return;
  const {form}=edit;
  const input=remove?null:{...form,quantity:optionalNumber(form.quantity),cost:optionalNumber(form.cost)};
  if(!useQuoteStore.getState().saveProjectCost(quote.id,edit.lineId,input,edit.expected)){
   setError(edit.expected!==quote?'The quote changed. Reopen this cost to edit the latest values.':
    'Enter a name and valid amounts. A confirmed cost needs an amount and any applicable quantity.');
   return;
  }
  setEdit(undefined);setError('');setMessage(remove?'Cost removed.':'Cost saved.');
 };
 return <details className="qrc-area">
  <summary>Project cost ledger · {money.format(summary.knownInternalCost)} known</summary>
  <p>Private costs that apply to the whole quote. Enter quantities or link a cost to measured project SF or measured material buying. Missing inputs stay unknown.</p>
  {entries.length>0&&<div className="qsr-table-scroll"><table>
   <thead><tr><th scope="col">Cost</th><th scope="col">Basis</th><th scope="col">Status</th><th scope="col">Total</th>{editable&&<th scope="col">Edit</th>}</tr></thead>
   <tbody>{entries.map(({line,metadata})=><tr key={line.id}>
    <th scope="row">{line.description}<small> · {projectCostCategories[metadata.category]}</small></th>
    <td>{basisLabel(line,metadata.basis)}</td>
    <td>{!line.includeInTotal?'Excluded':metadata.status==='confirmed'?'Confirmed':'Estimated'}</td>
    <td>{line.includeInTotal?display(amounts.get(line.id)):'—'}</td>
    {editable&&<td><button type="button" aria-label={'Edit project cost '+line.description} onClick={()=>begin(line)}>Edit</button></td>}
   </tr>)}</tbody>
  </table></div>}
  {allocations.length>0&&summary.costedLineCount>0&&<details>
   <summary>Allocation by measured SF</summary>
   <p>Shows each Area’s share of the known project costs. Profitability counts the ledger total once.</p>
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
     <label>{edit.form.basis==='flat'?'Amount':edit.form.basis==='material-percent'?'Percent of material buying':'Cost per unit'}<input type="number" min="0" max={edit.form.basis==='material-percent'?100:undefined} step="any" value={edit.form.cost}
      onChange={event=>patch({cost:event.target.value})}/></label>
     <label>Status<select disabled={linkedEdit} value={edit.form.status} onChange={event=>patch({status:event.target.value as Form['status']})}>
      <option value="estimated">Estimated</option><option value="confirmed">Confirmed</option>
     </select></label>
    </div>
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
