/** Shared pure geometry and page-range validation for PDF tools.
 * Rectangles are normalized against the visible, rotated PDF page. */
export type PdfRegion={x:number;y:number;width:number;height:number};
export type PdfPoint={x:number;y:number};
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export function regionBetween(a:PdfPoint,b:PdfPoint):PdfRegion{
 const x=Math.min(clamp(a.x),clamp(b.x)),y=Math.min(clamp(a.y),clamp(b.y));
 return {x,y,width:Math.max(clamp(a.x),clamp(b.x))-x,height:Math.max(clamp(a.y),clamp(b.y))-y};
}
export function validRegion(r:PdfRegion|null):r is PdfRegion{
 return !!r&&[r.x,r.y,r.width,r.height].every(Number.isFinite)&&r.x>=0&&r.y>=0&&
 r.width>=0.002&&r.height>=0.002&&r.x+r.width<=1.000001&&r.y+r.height<=1.000001;
}
/** Blank or "all" selects every page. Explicit ranges preserve user order. */
export function parsePdfPages(input:string,count:number):number[]{
 if(!Number.isSafeInteger(count)||count<1||count>10000)throw Error('Unsupported page count (1–10,000).');
 const range=input.trim().toLowerCase();
 if(!range||range==='all')return Array.from({length:count},(_,i)=>i+1);
 const pages:number[]=[];const seen=new Set<number>();
 for(const part of range.split(',')){
  const m=/^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
  if(!m)throw Error('Use page numbers or ranges, e.g. 1-5, 8, 12.');
  const first=Number(m[1]),last=Number(m[2]??m[1]);
  if(!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<1||last>count||first>last)
   throw Error('Page range must be ascending and within 1–'+count+'.');
  for(let i=first;i<=last;i++)if(!seen.has(i)){seen.add(i);pages.push(i);}
 }
 return pages;
}
export function pdfRegionPlacement(r:PdfRegion,viewport:{width:number;height:number;convertToPdfPoint:(x:number,y:number)=>number[]}){
 if(!validRegion(r))throw Error('Select a valid region first.');
 const x=r.x*viewport.width,y=(r.y+r.height)*viewport.height;
 const a=viewport.convertToPdfPoint(x,y),b=viewport.convertToPdfPoint(x+r.width*viewport.width,y),
  c=viewport.convertToPdfPoint(x,y-r.height*viewport.height);
 return {x:a[0],y:a[1],width:Math.hypot(b[0]-a[0],b[1]-a[1]),
  height:Math.hypot(c[0]-a[0],c[1]-a[1]),angle:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI};
}
export function rasterSize(width:number,height:number,dpi:number){
 if(![width,height,dpi].every(n=>Number.isFinite(n)&&n>0))throw Error('Invalid page size or DPI.');
 const w=Math.ceil(width*dpi/72),h=Math.ceil(height*dpi/72);
 if(w*h>30_000_000||w>16384||h>16384)throw Error('Page too large at this DPI. Choose a lower resolution.');
 return {width:w,height:h};
}
