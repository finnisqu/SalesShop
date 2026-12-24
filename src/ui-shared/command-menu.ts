/**
 * Portable keyboard intent for genuine vertical command menus only.
 * Native-disabled and aria-disabled actions are skipped. Keep existing
 * command handlers, confirmation gates, placement and pointer events in adapters.
 */
export type CommandMenuOrigin='trigger'|'item'|'nested'|'outside';
export type CommandMenuInput={
 key:string; open:boolean; origin:CommandMenuOrigin;
 enabled:readonly boolean[]; activeIndex:number;
 defaultPrevented?:boolean; isComposing?:boolean;
 ctrlKey?:boolean; altKey?:boolean; metaKey?:boolean; shiftKey?:boolean;
 triggerDisabled?:boolean;
};
export type CommandMenuIntent=
 | {kind:'ignore'}
 | {kind:'suppress'}
 | {kind:'focus';index:number;openFirst:boolean}
 | {kind:'close';restoreTrigger:boolean;allowNativeTab:boolean};
const ignore:CommandMenuIntent={kind:'ignore'};
export function initialCommandMenuFocus(enabled:readonly boolean[],edge:'first'|'last'='first'):number|null {
 if(edge==='first'){const i=enabled.indexOf(true);return i<0?null:i;}
 const i=enabled.lastIndexOf(true);return i<0?null:i;
}
export function commandMenuKey(input:CommandMenuInput):CommandMenuIntent {
 const {key,open,origin,enabled,activeIndex}=input;
 if(input.defaultPrevented||input.isComposing||input.ctrlKey||input.altKey||input.metaKey||
    (input.shiftKey&&key!=='Tab')||origin==='outside'||origin==='nested')return ignore;
 if(!open){
  if(origin!=='trigger'||input.triggerDisabled||!['ArrowDown','ArrowUp'].includes(key))return ignore;
  const index=initialCommandMenuFocus(enabled,key==='ArrowUp'?'last':'first');
  return index===null?{kind:'suppress'}:{kind:'focus',index,openFirst:true};
 }
 if(key==='Escape')return {kind:'close',restoreTrigger:true,allowNativeTab:false};
 if(key==='Tab')return {kind:'close',restoreTrigger:true,allowNativeTab:true};
 if(origin==='trigger'&&input.triggerDisabled)return ignore;
 if(origin==='item'&&(key==='Enter'||key===' '||key==='Spacebar')&&!enabled[activeIndex])return {kind:'suppress'};
 // An enabled button's browser-native Enter/Space generates exactly one click.
 if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return ignore;
 const valid=enabled.flatMap((isEnabled,index)=>isEnabled?[index]:[]);
 const first=valid[0],last=valid[valid.length-1];
 if(first===undefined||last===undefined)return {kind:'suppress'};
 let index:number;
 if(key==='Home')index=first;
 else if(key==='End')index=last;
 else if(origin==='trigger'||activeIndex<0||activeIndex>=enabled.length)
   index=key==='ArrowDown'?first:last;
 // Continue from position, even if a focused item becomes disabled live.
 else if(key==='ArrowDown')index=valid.find(i=>i>activeIndex)??first;
 else index=valid.filter(i=>i<activeIndex).at(-1)??last;
 return {kind:'focus',index,openFirst:false};
}
