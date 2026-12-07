import {describe,expect,it} from 'vitest';
import {quoteColumnsFor,quoteColumnsPreset,quoteColumnGroups,quoteColumnsStorageKey,quoteViewPresets,readQuoteColumns} from './quoteColumnViews';
describe('shared Quick Quote presentation preferences',()=>{
 it('has exclusive, predictable presets and detects custom selections',()=>{
  for(const name of Object.keys(quoteViewPresets) as (keyof typeof quoteViewPresets)[]){
   const columns=quoteColumnsFor(quoteViewPresets[name]);
   expect(quoteColumnsPreset(columns)).toBe(name);
   expect(Object.keys(columns)).toEqual([...quoteColumnGroups]);
  }
  const custom={...quoteColumnsFor(quoteViewPresets.Estimating),technical:true};
  expect(quoteColumnsPreset(custom)).toBe('Custom');
 });
 it('migrates the old switches, retains existing view choices and scopes saved choices to a user',()=>{
  const map=new Map<string,string>([
   ['salesshop:quick-quote-columns:areas-cost','1'],
   ['salesshop:quick-quote-columns:takeoffs-selling','1'],
   [quoteColumnsStorageKey('alice'),JSON.stringify(quoteColumnsFor(['technical']))],
  ]);
  const storage={getItem:(key:string)=>map.get(key)??null};
  expect(readQuoteColumns(storage,'alice')).toEqual(quoteColumnsFor(['technical']));
  expect(readQuoteColumns(storage,'bob')).toEqual(quoteColumnsFor(['cost','selling']));
  expect(readQuoteColumns(undefined,null)).toEqual(quoteColumnsFor([]));
  map.set(quoteColumnsStorageKey('bob'),'{"cost":"yes","review":true,"junk":true}');
  expect(readQuoteColumns(storage,'bob')).toEqual(quoteColumnsFor(['review']));
 });
 it('survives unavailable and corrupt browser storage',()=>{
  expect(readQuoteColumns({getItem:()=>{throw new Error('disabled');}},null)).toEqual(quoteColumnsFor([]));
  expect(readQuoteColumns({getItem:()=>'{malformed'},null)).toEqual(quoteColumnsFor([]));
 });
});
