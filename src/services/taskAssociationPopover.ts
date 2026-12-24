import {placeAnchoredPopup} from '../ui-shared/anchored-popup';
/** Pure, viewport-safe geometry for related-records search popovers.
 * Preserve legacy size, alignment, flipping and even offscreen anchor behavior.
 */
export function taskAssociationPopoverPlacement(
 anchor:Pick<DOMRect,'left'|'top'|'bottom'|'width'>,
 viewport:{width:number;height:number;offsetTop?:number;offsetLeft?:number},
 measuredHeight?:number,
 alignment:'start'|'end'='start',
){
 const {side:_,...placement}=placeAnchoredPopup(anchor,viewport,{
  desiredWidth:Math.max(anchor.width,230),
  desiredHeight:Math.min(264,Math.max(64,measuredHeight??264)),
  margin:8,gap:6,alignment,flipReserve:8,preferredBelowMinimum:125,
  constrainAnchor:false,
 });
 return placement;
}

