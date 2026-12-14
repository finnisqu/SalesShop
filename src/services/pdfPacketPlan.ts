import {parsePdfPages,validRegion,type PdfRegion} from './pdfToolGeometry';

export type PacketPage={id:number;source:number;turns:number};
export type CropMargins={top:number;right:number;bottom:number;left:number};
export type StampPosition='top-left'|'top-right'|'bottom-left'|'bottom-right'|'center';
export type PacketPreset={
 version:1;name:string;mask:PdfRegion|null;crop:CropMargins;stamp:string;stampPosition:StampPosition;
 stampOpacity:number;numberPages:boolean;numberStart:number;cover:boolean;coverHeading:string;
};
export const ZERO_CROP:CropMargins={top:0,right:0,bottom:0,left:0};
export const DEFAULT_PRESET:PacketPreset={version:1,name:'Supplier packet',mask:null,crop:ZERO_CROP,
 stamp:'',stampPosition:'bottom-left',stampOpacity:0.85,numberPages:false,numberStart:1,
 cover:false,coverHeading:'SHOP DRAWINGS'};
export const MAX_PACKET_PAGES=1000;
export function initialPacket(count:number):PacketPage[]{
 if(!Number.isInteger(count)||count<1||count>MAX_PACKET_PAGES)throw Error('Packet workbench supports 1–1,000 source pages.');
 return Array.from({length:count},(_,i)=>({id:i+1,source:i+1,turns:0}));
}
export function packetPositions(range:string,length:number):number[]{
 return parsePdfPages(range,length).map(n=>n-1);
}
export function movePacketPage(pages:readonly PacketPage[],from:number,to:number):PacketPage[]{
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=pages.length||to>=pages.length)throw Error('Invalid page position.');
 const next=[...pages];const [item]=next.splice(from,1);next.splice(to,0,item);return next;
}
export function editPacket(pages:readonly PacketPage[],positions:readonly number[],action:'left'|'right'|'delete'|'duplicate'):PacketPage[]{
 if(positions.some(i=>!Number.isInteger(i)||i<0||i>=pages.length))throw Error('Invalid page selection.');
 const selected=new Set(positions);
 let nextId=pages.reduce((max,p)=>Math.max(max,p.id),0)+1;
 const next=pages.flatMap((p,i)=>{
  if(!selected.has(i))return [p];
  if(action==='delete')return [];
  if(action==='duplicate')return [p,{...p,id:nextId++}];
  return [{...p,turns:(p.turns+(action==='right'?1:3))%4}];
 });
 if(!next.length)throw Error('Keep at least one page in the packet.');
 if(next.length>MAX_PACKET_PAGES)throw Error('Output packet cannot exceed 1,000 pages.');
 return next;
}
export function validCrop(c:CropMargins){
 return Object.values(c).every(n=>Number.isFinite(n)&&n>=0&&n<=45)&&c.top+c.bottom<=80&&c.left+c.right<=80;
}
export function normalizeTurn(angle:number){
 if(!Number.isFinite(angle)||angle%90!==0)throw Error('Unsupported page rotation.');
 return ((angle%360)+360)%360;
}
export type PageBox={x:number;y:number;width:number;height:number};
/** PDF user space -> displayed orientation. All dimensions in PDF user units. */
export function visualFrame(box:PageBox,angle:number){
 const {x,y,width:w,height:h}=box;
 if(![x,y,w,h].every(Number.isFinite)||w<=0||h<=0)throw Error('Invalid PDF page box.');
 const rotation=normalizeTurn(angle);
 const width=rotation%180?h:w,height=rotation%180?w:h;
 const point=(u:number,v:number):[number,number]=>{
  if(rotation===90)return [x+v,y+u];
  if(rotation===180)return [x+w-u,y+v];
  if(rotation===270)return [x+w-v,y+h-u];
  return [x+u,y+h-v];
 };
 return {width,height,angle:rotation,point};
}
export function cropPageBox(box:PageBox,angle:number,crop:CropMargins):PageBox{
 if(!validCrop(crop))throw Error('Margins must be 0–45% and leave at least 20% of each dimension.');
 const f=visualFrame(box,angle);
 const a=f.point(f.width*crop.left/100,f.height*crop.top/100);
 const b=f.point(f.width*(1-crop.right/100),f.height*(1-crop.bottom/100));
 return {x:Math.min(a[0],b[0]),y:Math.min(a[1],b[1]),width:Math.abs(a[0]-b[0]),height:Math.abs(a[1]-b[1])};
}
const isText=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&/^[\x20-\x7E]*$/.test(v);
export function validatePreset(raw:unknown):PacketPreset{
 if(!raw||typeof raw!=='object')throw Error('Invalid preset.');
 const p=raw as Partial<PacketPreset>;
 if(p.version!==1||!isText(p.name,80)||!p.name.trim()||!isText(p.stamp,100)||
  !isText(p.coverHeading,100)||!p.coverHeading.trim()||!p.crop||
  !['top','right','bottom','left'].every(k=>typeof p.crop?.[k as keyof CropMargins]==='number')||
  !validCrop(p.crop)||!['top-left','top-right','bottom-left','bottom-right','center'].includes(p.stampPosition??'')||
  typeof p.stampOpacity!=='number'||!Number.isFinite(p.stampOpacity)||p.stampOpacity<0.1||p.stampOpacity>1||
  typeof p.numberPages!=='boolean'||typeof p.cover!=='boolean'||
  typeof p.numberStart!=='number'||!Number.isInteger(p.numberStart)||p.numberStart<1||p.numberStart>99999||
  (p.mask!==null&&!validRegion(p.mask??null)))throw Error('Invalid preset fields. Use plain printable English/ASCII text and valid geometry.');
 return {version:1,name:p.name,mask:p.mask?{...p.mask}:null,
  crop:{top:p.crop.top,right:p.crop.right,bottom:p.crop.bottom,left:p.crop.left},
  stamp:p.stamp,stampPosition:p.stampPosition!,stampOpacity:p.stampOpacity,
  numberPages:p.numberPages,numberStart:p.numberStart,cover:p.cover,coverHeading:p.coverHeading};
}
export function parsePreset(text:string){
 if(text.length>20000)throw Error('Preset is too large.');
 return validatePreset(JSON.parse(text));
}
