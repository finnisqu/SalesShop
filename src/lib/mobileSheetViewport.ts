/** Shared handset sheet geometry. VisualViewport dimensions shrink on iOS
 * when the software keyboard is raised, unlike some 100dvh measurements. */
export const MOBILE_SHEET_MEDIA_QUERY=
 '(max-width:760px), (orientation:landscape) and (max-height:520px) and (pointer:coarse)';

export interface MobileSheetViewportInput{
 viewportHeight:number;
 visualHeight?:number|null;
 visualTop?:number|null;
}
export function mobileSheetViewportGeometry(input:MobileSheetViewportInput){
 const layoutHeight=Number.isFinite(input.viewportHeight)&&input.viewportHeight>0
  ?input.viewportHeight:1;
 const visualHeight=input.visualHeight;
 const height=visualHeight!=null&&Number.isFinite(visualHeight)&&visualHeight>0
  ?Math.min(layoutHeight,visualHeight):layoutHeight;
 const visualTop=input.visualTop;
 const top=visualTop!=null&&Number.isFinite(visualTop)&&visualTop>0
  ?Math.min(visualTop,Math.max(0,layoutHeight-height)):0;
 return {top:Math.round(top),height:Math.max(1,Math.round(height))};
}

/** WebKit can report innerHeight (and sometimes clientHeight) as the
 * keyboard-shortened height while offsetTop is still relative to the
 * layout viewport. The native visual bottom is a lower bound on that
 * layout height; do not clamp a real keyboard pan back to zero. */
export function mobileSheetBrowserViewportGeometry(
 input:MobileSheetViewportInput & {layoutViewportHeight:number},
){
 const {viewportHeight,layoutViewportHeight,visualHeight,visualTop}=input;
 const visualBottom=visualHeight!=null&&Number.isFinite(visualHeight)&&visualHeight>0&&
  visualTop!=null&&Number.isFinite(visualTop)&&visualTop>=0
  ?visualHeight+visualTop:0;
 const layout=Math.max(
  Number.isFinite(viewportHeight)?viewportHeight:0,
  Number.isFinite(layoutViewportHeight)?layoutViewportHeight:0,
  visualBottom,
 );
 return mobileSheetViewportGeometry({...input,viewportHeight:layout});
}

/** Scroll only the focused form body, not the document behind the portal.
 * For a field taller than the available body, align its top instead of
 * alternating between its top and bottom on successive viewport events. */
export function mobileSheetFieldScrollDelta(
 fieldTop:number,fieldBottom:number,bodyTop:number,bodyBottom:number,
){
 const top=bodyTop+10,bottom=bodyBottom-10;
 if(![fieldTop,fieldBottom,top,bottom].every(Number.isFinite)||bottom<=top)return 0;
 if(fieldBottom-fieldTop>bottom-top)return fieldTop-top;
 if(fieldTop<top)return fieldTop-top;
 if(fieldBottom>bottom)return fieldBottom-bottom;
 return 0;
}

/** Distinguish keyboard occlusion from browser toolbar movement even when
 * innerHeight is itself resized. Baselines are reset when screen orientation
 * changes; pinch zoom must not be mistaken for a keyboard. */
export function mobileFormKeyboardOpen(input:{
 editing:boolean;scale:number;baselineHeight:number;visualHeight:number;hiddenBottom:number;
}):boolean{
 const {editing,scale,baselineHeight,visualHeight,hiddenBottom}=input;
 return editing&&Number.isFinite(scale)&&Math.abs(scale-1)<0.05&&
  Number.isFinite(visualHeight)&&visualHeight>0&&
  Math.max(baselineHeight-visualHeight,hiddenBottom)>160;
}
