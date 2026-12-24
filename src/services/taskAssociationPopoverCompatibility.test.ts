import {describe,it,expect} from 'vitest';
import {taskAssociationPopoverPlacement} from './taskAssociationPopover';

// Exact frozen baseline from aa93b416. Test oracle only, never runtime.
/** Pure, viewport-safe geometry for related-records search popovers. */
export function legacyPlacement(
 anchor:Pick<DOMRect,'left'|'top'|'bottom'|'width'>,
 viewport:{width:number;height:number;offsetTop?:number;offsetLeft?:number},
 measuredHeight?:number,
 alignment:'start'|'end'='start',
){
 const margin=8,gap=6,desiredHeight=Math.min(264,Math.max(64,measuredHeight??264));
 // visualViewport can shrink and move when the iOS keyboard opens.
 // Treat its rectangle, not the layout viewport, as the usable screen.
 const visibleTop=viewport.offsetTop??0;
 const visibleLeft=viewport.offsetLeft??0;
 const visibleBottom=visibleTop+viewport.height;
 const visibleRight=visibleLeft+viewport.width;
 const below=Math.max(0,visibleBottom-anchor.bottom-gap-margin);
 const above=Math.max(0,anchor.top-visibleTop-gap-margin);
 // Prefer the side with enough room for a complete result and footer,
 // rather than clipping a one-item result under the Activity form.
 const showAbove=(below<desiredHeight+8&&above>below)||(below<125&&above>below);
 const available=showAbove?above:below;
 const maxHeight=Math.min(desiredHeight,available);
 const width=Math.min(Math.max(anchor.width,230),Math.max(0,viewport.width-2*margin));
 const alignedLeft=alignment==='end'?anchor.left+anchor.width-width:anchor.left;
 const left=Math.max(visibleLeft+margin,Math.min(alignedLeft,visibleRight-width-margin));
 const top=showAbove?Math.max(visibleTop+margin,anchor.top-gap-maxHeight):Math.min(anchor.bottom+gap,visibleBottom-margin);

 return {top,left,width,maxHeight};
}

describe('shared popup compatibility',()=>{
 it('preserves the entire historical placement contract, including offscreen/fractional anchors and tiny viewports',()=>{
  let cases=0;
  for(const width of [0,7,16,17,320,390,1280.25])
   for(const height of [0,7,16,17,300,760.5])
    for(const offsetTop of [0,137.25])
     for(const offsetLeft of [0,65.5])
      for(const top of [-200,0,12,138.25,420.625,999])
       for(const left of [-200,75.125,500,1450])
        for(const measured of [undefined,0,64,95,125.5,264,400])
         for(const alignment of ['start','end'] as const){
          const a={top,bottom:top+28.125,left,width:137.625};
          const v={width,height,offsetTop,offsetLeft};
          expect(taskAssociationPopoverPlacement(a,v,measured,alignment)).toEqual(legacyPlacement(a,v,measured,alignment));
          cases++;
         }
  expect(cases).toBe(56448);
 });
});

