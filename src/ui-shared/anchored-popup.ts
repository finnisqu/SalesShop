/** Framework-independent positioning, in layout-viewport CSS pixels.
 * Candidate source location only; cross-repository ownership still undecided.
 */
export interface AnchorRect {left:number;top:number;bottom:number;width:number}
export interface VisibleViewport {width:number;height:number;offsetTop?:number;offsetLeft?:number}
export interface PopupOptions {
  desiredWidth:number; desiredHeight:number; margin:number; gap:number;
  alignment:'start'|'end'; flipReserve?:number; preferredBelowMinimum?:number;
  /** False preserves historical SalesShop geometry for offscreen anchors and tiny viewports. */
  constrainAnchor?:boolean;
}
export interface PopupPlacement {top:number;left:number;width:number;maxHeight:number;side:'above'|'below'}
export function placeAnchoredPopup(anchor:AnchorRect, viewport:VisibleViewport, options:PopupOptions):PopupPlacement {
  const x=viewport.offsetLeft??0,y=viewport.offsetTop??0;
  const constrained=options.constrainAnchor!==false;
  const mx=constrained?Math.min(options.margin,viewport.width/2):options.margin;
  const my=constrained?Math.min(options.margin,viewport.height/2):options.margin;
  const leftBound=x+mx,rightBound=x+viewport.width-mx;
  const topBound=y+my,bottomBound=y+viewport.height-my;
  const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(v,max));
  const belowStart=constrained?clamp(anchor.bottom+options.gap,topBound,bottomBound):Math.min(anchor.bottom+options.gap,bottomBound);
  const aboveEnd=constrained?clamp(anchor.top-options.gap,topBound,bottomBound):anchor.top-options.gap;
  const below=constrained?bottomBound-belowStart:Math.max(0,y+viewport.height-anchor.bottom-options.gap-my);
  const above=constrained?aboveEnd-topBound:Math.max(0,anchor.top-y-options.gap-my);
  const fullBelow=Math.max(options.desiredHeight+(options.flipReserve??0),options.preferredBelowMinimum??0);
  const side=below<fullBelow&&above>below?'above':'below';
  const maxHeight=Math.min(Math.max(0,options.desiredHeight),side==='above'?above:below);
  const width=Math.min(Math.max(0,options.desiredWidth),Math.max(0,viewport.width-2*mx));
  const aligned=options.alignment==='end'?anchor.left+anchor.width-width:anchor.left;
  const top=side==='above'?(constrained?aboveEnd-maxHeight:Math.max(topBound,aboveEnd-maxHeight)):belowStart;
  const left=constrained?clamp(aligned,leftBound,rightBound-width):Math.max(leftBound,Math.min(aligned,x+viewport.width-width-mx));
  return {top,left,width,maxHeight,side};
}

