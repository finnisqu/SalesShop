import {test,expect} from 'vitest';
const assert={deepEqual:(actual:unknown,expected:unknown)=>expect(actual).toEqual(expected),equal:(actual:unknown,expected:unknown)=>expect(actual).toBe(expected)};
import {commandMenuKey as key,initialCommandMenuFocus as initial,type CommandMenuInput} from './command-menu';
const base={key:'ArrowDown',open:true,origin:'item' as const,enabled:[true,false,true,false,true],activeIndex:2};
const run=(input:Partial<CommandMenuInput>)=>key({...base,...input});
const focus=(index:number,openFirst=false)=>({kind:'focus',index,openFirst});
const ignore={kind:'ignore'},suppress={kind:'suppress'};
test('arrow navigation wraps and skips native/aria-disabled commands',()=>{
 assert.deepEqual(run({key:'ArrowDown'}),focus(4));
 assert.deepEqual(run({key:'ArrowDown',activeIndex:4}),focus(0));
 assert.deepEqual(run({key:'ArrowUp',activeIndex:0}),focus(4));
 assert.deepEqual(run({key:'ArrowUp'}),focus(0));
});
test('Home and End seek eligible endpoints',()=> {
 assert.deepEqual(run({key:'Home',enabled:[false,true,false,true,false]}),focus(1));
 assert.deepEqual(run({key:'End',enabled:[false,true,false,true,false]}),focus(3));
 assert.deepEqual(initial([false,true,false,true,false]),1);
 assert.deepEqual(initial([false,true,false,true,false],'last'),3);
});
test('trigger ArrowDown/up open and focus the proper endpoint',()=>{
 assert.deepEqual(run({key:'ArrowDown',open:false,origin:'trigger'}),focus(0,true));
 assert.deepEqual(run({key:'ArrowUp',open:false,origin:'trigger'}),focus(4,true));
 assert.deepEqual(run({key:'ArrowDown',open:false,origin:'trigger',triggerDisabled:true}),ignore);
 assert.deepEqual(run({key:'ArrowUp',origin:'trigger'}),focus(4,false));
});
test('empty or all-disabled menus never choose a command',()=>{
 for(const enabled of [[],[false,false]]) {
  assert.equal(initial(enabled),null);
  for(const k of ['ArrowDown','ArrowUp','Home','End'])assert.deepEqual(run({key:k,enabled}),suppress);
  assert.deepEqual(run({key:'ArrowDown',open:false,origin:'trigger',enabled}),suppress);
 }
});
test('live disability and missing active index navigate deterministically',()=>{
 assert.deepEqual(run({key:'ArrowDown',activeIndex:1}),focus(2));
 assert.deepEqual(run({key:'ArrowUp',activeIndex:1}),focus(0));
 assert.deepEqual(run({key:'ArrowUp',activeIndex:-1}),focus(4));
});
test('Escape only closes owned open menu, ignores nested/outside or previously handled event',()=>{
 const close={kind:'close',restoreTrigger:true,allowNativeTab:false};
 assert.deepEqual(run({key:'Escape'}),close);
 assert.deepEqual(run({key:'Escape',origin:'trigger',triggerDisabled:true}),close);
 for(const origin of ['nested','outside'] as const)assert.deepEqual(run({key:'Escape',origin}),ignore);
 assert.deepEqual(run({key:'Escape',defaultPrevented:true}),ignore);
 assert.deepEqual(run({key:'Escape',open:false}),ignore);
});
test('Tab closes without preventing browser tab traversal',()=>{
 for(const shiftKey of [false,true])assert.deepEqual(run({key:'Tab',shiftKey}),{kind:'close',restoreTrigger:true,allowNativeTab:true});
 assert.deepEqual(run({key:'Tab',origin:'outside'}),ignore);
});
test('native activation remains native and disabled activation suppressed',()=>{
 for(const k of ['Enter',' ','Spacebar']){
  assert.deepEqual(run({key:k}),ignore);
  assert.deepEqual(run({key:k,activeIndex:1}),suppress);
  assert.deepEqual(run({key:k,open:false,origin:'trigger'}),ignore);
 }
});
test('unowned keystrokes, handled events, and shortcuts are not intercepted',()=>{
 for(const k of ['ArrowDown','Escape','Home','End'])for(const origin of ['outside','nested'] as const)assert.deepEqual(run({key:k,origin}),ignore);
 for(const flags of [{isComposing:true},{altKey:true},{metaKey:true},{ctrlKey:true},{shiftKey:true},{defaultPrevented:true}])
  assert.deepEqual(run({key:'ArrowDown',...flags}),ignore);
 assert.deepEqual(run({key:'a'}),ignore);
});

