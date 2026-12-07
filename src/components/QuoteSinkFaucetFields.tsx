import {FAUCET_HOLE_OFFSETS_IN} from '../services/quoteTakeoffsLite';
export function QuoteSinkFaucetFields({offsets,disabled,onChange}:{offsets?:number[];disabled:boolean;onChange:(offsets:number[])=>void}){
 const current=offsets??[0];
 return <div className="qqt-faucet-fields">
  <strong>Faucet holes · {current.length}</strong>
  <small>Fabrication reference · 2″ between positions</small>
  <div className="qqt-faucet-positions" role="group" aria-label="Faucet hole locations">
   {FAUCET_HOLE_OFFSETS_IN.map(offset=><label key={offset}>
    <input type="checkbox" disabled={disabled} aria-label={offset===0?'Center faucet hole':Math.abs(offset)+' inches '+(offset<0?'left':'right')}
     checked={current.includes(offset)} onChange={e=>onChange(e.target.checked?[...new Set([...current,offset])].sort((a,b)=>a-b):current.filter(n=>n!==offset))}/>
    <small>{offset===0?'C':offset>0?'+'+offset:offset}</small>
   </label>)}
  </div>
  <div className="qqt-sheet-option-buttons">
   <button type="button" disabled={disabled} onClick={()=>onChange([])}>Clear holes</button>
   <button type="button" disabled={disabled} onClick={()=>onChange([0])}>Center only</button>
   <button type="button" disabled={disabled} onClick={()=>onChange([-2,0,2])}>4″ spread</button>
  </div>
 </div>;
}
