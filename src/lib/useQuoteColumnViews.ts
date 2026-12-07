import {useCallback,useState} from 'react';
import {useAuthStore} from '../store/authStore';
import {quoteColumnsFor,quoteColumnsStorageKey,quoteViewPresets,readQuoteColumns,
 type QuoteColumnGroup,type QuoteColumns,type QuoteViewPreset} from '../services/quoteColumnViews';

const storage=()=>{try{return window.localStorage;}catch{return undefined;}};
export function useQuoteColumnViews(){
 const userId=useAuthStore(s=>s.user?.id??null);
 const [saved,setSaved]=useState(()=>({userId,columns:readQuoteColumns(storage(),userId)}));
 const columns=saved.userId===userId?saved.columns:readQuoteColumns(storage(),userId);
 const change=useCallback((next:QuoteColumns)=>{
  setSaved({userId,columns:next});
  try{storage()?.setItem(quoteColumnsStorageKey(userId),JSON.stringify(next));}catch{/* UI only */}
 },[userId]);
 return {columns,toggle:(group:QuoteColumnGroup)=>change({...columns,[group]:!columns[group]}),
  preset:(name:QuoteViewPreset)=>change(quoteColumnsFor(quoteViewPresets[name]))};
}
