import type {Quote} from '../types/quote';
import {quoteReviewMaterialTotals} from '../services/quoteReviewMaterialTotals';
import './quote-review-material-totals.css';

const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const sf=new Intl.NumberFormat('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const slabs=new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const slabText=(count:number,half:boolean)=>slabs.format(count)+(half?(count===1?' half-slab':' half-slabs'):'');
const areaText=(count:number)=>count+(count===1?' area':' areas');

export function QuoteReviewMaterialTotals({quote}:{quote:Quote}){
 const rows=quoteReviewMaterialTotals(quote);
 return <section className="qqr-material-totals" aria-label="Material and slab totals">
  <header><h4>Material &amp; slab totals</h4>
   <p>Measured SF and estimated slabs to buy. Shared slabs are counted once.</p></header>
  {!rows.length?<p>No measured countertop areas on this quote.</p>:<div className="qqr-material-totals-scroll">
   <table>
    <thead><tr><th scope="col">Material</th><th scope="col">Measured SF</th><th scope="col">Slabs to buy</th><th scope="col">Known buying cost</th><th scope="col">Catalog price dates</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.key}>
     <th scope="row"><strong>{row.label}</strong>{row.detail&&<small>{row.detail}</small>}</th>
     <td>{sf.format(row.measuredSf)}</td>
     <td>{row.nonSlabAreas===row.areas?'Non-slab format':row.missingSlabAreas
       ?<><strong>{row.knownSlabs>0?slabText(row.knownSlabs,row.halfSlab)+' known':'Not estimated'}</strong>
        <small>{row.issue==='unassigned'?'Assign a material':row.issue==='invalid-pool'?'Review shared slab pool':'Add slab size or purchase count'} · {areaText(row.missingSlabAreas)}</small></>
       :slabText(row.knownSlabs,row.halfSlab)}</td>
     <td>{row.missingBuyingAreas===row.areas?'Not estimated':currency.format(row.knownBuyingCost)}
      {row.missingBuyingAreas>0&&<small>{areaText(row.missingBuyingAreas)} incomplete</small>}</td>
     <td>{row.priceDates.length?row.priceDates.join(' · '):'Undated'}
      {row.priceDates.length>0&&row.undatedAreas>0&&<small>{areaText(row.undatedAreas)} undated</small>}</td>
    </tr>)}</tbody>
   </table>
  </div>}
 </section>;
}
