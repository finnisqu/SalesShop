import {useState,useEffect} from 'react';
/** Preferences are browser-local UI settings, never quote data or a cloud mutation. */
export function useQuoteColumnPreference(key:string){
 const storageKey='salesshop:quick-quote-columns:'+key;
 const [value,setValue]=useState(()=>{try{return localStorage.getItem(storageKey)==='1';}catch{return false;}});
 useEffect(()=>{try{localStorage.setItem(storageKey,value?'1':'0');}catch{/* optional browser preference */}},[storageKey,value]);
 return [value,setValue] as const;
}
