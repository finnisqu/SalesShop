import {quoteColumnLabels,quoteColumnsPreset,quoteViewPresets,type QuoteViewPreset,type QuoteColumnGroup,type QuoteColumns} from '../services/quoteColumnViews';
export type QuoteColumnControlsProps={columns:QuoteColumns;onToggle:(group:QuoteColumnGroup)=>void;onPreset:(preset:QuoteViewPreset)=>void};
export function QuoteColumnControls({columns,onToggle,onPreset}:QuoteColumnControlsProps){
 const preset=quoteColumnsPreset(columns);
 return <div className="qq-column-controls" role="group" aria-label="Quote view and additional columns">
  <label>View <select aria-label="Quote view preset" value={preset} onChange={e=>{
   if(e.target.value in quoteViewPresets)onPreset(e.target.value as QuoteViewPreset);
  }}><option value="Custom" disabled>Custom</option>
   {Object.keys(quoteViewPresets).map(name=><option key={name}>{name}</option>)}
  </select></label>
  {(['material','selling','cost','technical','review'] as const).map(group=><button type="button" key={group}
   data-quote-column={group} className={group==='technical'?'qq-column-mobile-technical':undefined} aria-pressed={columns[group]} onClick={()=>onToggle(group)}>{quoteColumnLabels[group]}</button>)}
 </div>;
}
