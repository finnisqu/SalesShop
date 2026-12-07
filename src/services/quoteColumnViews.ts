/** View choices are presentation-only; they are not part of any Quote or revision. */
export const quoteColumnGroups=['material','selling','cost','technical','review'] as const;
export type QuoteColumnGroup=typeof quoteColumnGroups[number];
export type QuoteColumns=Record<QuoteColumnGroup,boolean>;
export const quoteColumnLabels:Record<QuoteColumnGroup,string>={
 material:'Material columns',selling:'Selling columns',cost:'Cost columns',
 technical:'Technical columns',review:'Review columns',
};
export const quoteViewPresets={
 Quick:[],Estimating:['material','selling','cost'],Fabrication:['technical'],
 Review:['material','selling','cost','review'],
} as const satisfies Record<string,readonly QuoteColumnGroup[]>;
export type QuoteViewPreset=keyof typeof quoteViewPresets;
export function quoteColumnsFor(groups:readonly QuoteColumnGroup[]):QuoteColumns {
 return Object.fromEntries(quoteColumnGroups.map(key=>[key,groups.includes(key)])) as QuoteColumns;
}
export function quoteColumnsPreset(columns:QuoteColumns):QuoteViewPreset|'Custom' {
 return (Object.keys(quoteViewPresets) as QuoteViewPreset[]).find(name=>
  quoteColumnGroups.every(group=>columns[group]===quoteColumnsFor(quoteViewPresets[name])[group]))??'Custom';
}
type ReadStorage=Pick<Storage,'getItem'>;
export const quoteColumnsStorageKey=(userId:string|null)=>'salesshop:quick-quote-view:v1:'+(userId??'local');
export function readQuoteColumns(storage:ReadStorage|undefined,userId:string|null):QuoteColumns{
 const defaults=quoteColumnsFor([]);
 try{
  if(!storage)return defaults;
  const raw=storage.getItem(quoteColumnsStorageKey(userId));
  if(raw){
   const saved:unknown=JSON.parse(raw);
   if(saved&&typeof saved==='object'){
    for(const key of quoteColumnGroups)defaults[key]=(saved as Record<string,unknown>)[key]===true;
    return defaults;
   }
  }
  // Carry over the old switches on first use; thereafter remember one view
  // for both worksheets, independently for every signed-in user.
  const legacy=(key:string)=>storage.getItem('salesshop:quick-quote-columns:'+key)==='1';
  return {...defaults,cost:legacy('areas-cost')||legacy('takeoffs-cost'),
   selling:legacy('takeoffs-selling'),technical:legacy('takeoffs-technical')};
 }catch{return defaults;}
}
