import {PDFDocument,StandardFonts,degrees,rgb,type PDFPage,type PDFFont,type PDFImage} from 'pdf-lib';
import {cropPageBox,visualFrame,normalizeTurn,validatePreset,MAX_PACKET_PAGES,type PacketPage,type PacketPreset,type PageBox,type StampPosition} from './pdfPacketPlan';
import type {PdfRegion} from './pdfToolGeometry';

export type PacketJob={
 source:ArrayBuffer|Uint8Array;pages:readonly PacketPage[];preset:PacketPreset;
 project:string;revision:string;preparedBy:string;logo?:{name:string;bytes:ArrayBuffer};
 signal:AbortSignal;progress:(done:number,total:number)=>void;
};
const ink=rgb(.13,.19,.27),muted=rgb(.32,.37,.43),accent=rgb(.12,.29,.46);
const guard=(signal:AbortSignal)=>{if(signal.aborted)throw Error('Packet export cancelled.');};
function visibleBox(page:PDFPage):PageBox{
 const m=page.getMediaBox(),c=page.getCropBox();
 const x=Math.max(m.x,c.x),y=Math.max(m.y,c.y),right=Math.min(m.x+m.width,c.x+c.width),top=Math.min(m.y+m.height,c.y+c.height);
 if(right<=x||top<=y)throw Error('Unsupported page: crop and media boxes do not intersect.');
 return {x,y,width:right-x,height:top-y};
}
function applyMask(page:PDFPage,region:PdfRegion,logo:PDFImage|null){
 const f=visualFrame(visibleBox(page),page.getRotation().angle);
 const w=region.width*f.width,h=region.height*f.height;
 const [x,y]=f.point(region.x*f.width,(region.y+region.height)*f.height);
 page.drawRectangle({x,y,width:w,height:h,rotate:degrees(f.angle),color:rgb(1,1,1)});
 if(logo){
  const s=Math.min(w/logo.width,h/logo.height),iw=logo.width*s,ih=logo.height*s;
  const [ix,iy]=f.point(region.x*f.width+(w-iw)/2,(region.y+region.height)*f.height-(h-ih)/2);
  page.drawImage(logo,{x:ix,y:iy,width:iw,height:ih,rotate:degrees(f.angle)});
 }
}
function stamp(page:PDFPage,font:PDFFont,label:string,position:StampPosition,opacity:number,bold=false){
 if(!label)return;
 const f=visualFrame(visibleBox(page),page.getRotation().angle);
 const pad=Math.min(18,f.width*.035,f.height*.035);
 const nominal=Math.min(bold?24:11,f.height*.075);
 const atOne=font.widthOfTextAtSize(label,1);
 const size=Math.min(nominal,(f.width-2*pad)/Math.max(atOne,1));
 if(size<2)throw Error('Stamp text is too long for a page.');
 const w=font.widthOfTextAtSize(label,size);
 const u=position==='center'?(f.width-w)/2:position.endsWith('right')?f.width-pad-w:pad;
 const v=position==='center'?(f.height+size)/2:position.startsWith('top')?pad+size:f.height-pad;
 const [x,y]=f.point(u,v);
 page.drawText(label,{x,y,font,size,rotate:degrees(f.angle),opacity,color:bold?accent:muted});
}
function printable(text:string,max:number){
 if(text.length>max||!/^[\x20-\x7E]*$/.test(text))throw Error('Cover fields must use printable ASCII text (up to '+max+' characters).');
 return text.trim();
}
function coverPage(out:PDFDocument,regular:PDFFont,bold:PDFFont,preset:PacketPreset,job:PacketJob,count:number){
 const page=out.addPage([612,792]);
 page.drawRectangle({x:0,y:680,width:612,height:112,color:accent});
 function line(text:string,x:number,y:number,nominal:number,font=regular,color=ink,max=504){
  if(!text)return;
  const size=Math.min(nominal,max/Math.max(1,font.widthOfTextAtSize(text,1)));
  page.drawText(text,{x,y,size,font,color});
 }
 line(preset.coverHeading,54,727,30,bold,rgb(1,1,1));
 line('DOCUMENT PACKET',54,700,11,regular,rgb(1,1,1));
 const data=[['PROJECT',printable(job.project,150)],['REVISION',printable(job.revision,80)],['PREPARED BY',printable(job.preparedBy,120)],['DRAWING SHEETS',String(count)]];
 data.forEach(([label,value],i)=>{const y=614-i*82;line(label,54,y,11,bold,muted);line(value||'Not specified',54,y-27,22);});
 page.drawLine({start:{x:54,y:218},end:{x:558,y:218},thickness:1,color:muted,opacity:.4});
 line('Prepared with SalesShop',54,184,11,regular,muted);
}
export async function buildPdfPacket(job:PacketJob):Promise<Uint8Array>{
 const {signal,pages,progress}=job,preset=validatePreset(job.preset);
 guard(signal);
 if(!pages.length||pages.length>MAX_PACKET_PAGES)throw Error('Keep 1–1,000 output sheets.');
 const src=await PDFDocument.load(job.source),count=src.getPageCount();
 if(pages.some(p=>!Number.isInteger(p.source)||p.source<1||p.source>count||!Number.isInteger(p.turns)||p.turns<0||p.turns>3))throw Error('Invalid source page or rotation.');
 const out=await PDFDocument.create();
 const regular=await out.embedFont(StandardFonts.Helvetica),bold=await out.embedFont(StandardFonts.HelveticaBold);
 let logo:PDFImage|null=null;
 if(job.logo){
  if(!preset.mask)throw Error('Select a cover region before adding a replacement logo.');
  if(job.logo.bytes.byteLength>5*1024*1024)throw Error('Logo must be no larger than 5 MB.');
  if(/\.png$/i.test(job.logo.name))logo=await out.embedPng(job.logo.bytes);
  else if(/\.jpe?g$/i.test(job.logo.name))logo=await out.embedJpg(job.logo.bytes);
  else throw Error('Use a PNG or JPEG logo.');
 }
 const unique=[...new Set(pages.map(p=>p.source-1))];
 guard(signal);
 const copied=await out.copyPages(src,unique);
 const available=new Map(unique.map((n,i)=>[n,copied[i]]));
 if(preset.cover)coverPage(out,regular,bold,preset,job,pages.length);
 progress(0,pages.length);
 const cropActive=Object.values(preset.crop).some(n=>n>0);
 for(let i=0;i<pages.length;i++){
  guard(signal);
  const item=pages[i],index=item.source-1;
  // Copy duplicates independently so edits never share a mutable PDF page dictionary.
  const target=available.get(index)??(await out.copyPages(src,[index]))[0];
  available.delete(index);out.addPage(target);
  if(preset.mask)applyMask(target,preset.mask,logo);
  const angle=normalizeTurn(target.getRotation().angle+item.turns*90);
  if(item.turns)target.setRotation(degrees(angle));
  if(cropActive){
   const c=cropPageBox(visibleBox(target),angle,preset.crop);
   target.setCropBox(c.x,c.y,c.width,c.height);
  }
  if(preset.stamp)stamp(target,bold,preset.stamp,preset.stampPosition,preset.stampOpacity,true);
  if(preset.numberPages)stamp(target,regular,'Sheet '+(preset.numberStart+i)+' / '+(preset.numberStart+pages.length-1),
    preset.stamp&&preset.stampPosition==='bottom-right'?'bottom-left':'bottom-right',1);
  progress(i+1,pages.length);
  // Yield so browser updates and cancellation can be observed on large packets.
  if(i%8===7)await new Promise<void>(resolve=>setTimeout(resolve,0));
 }
 guard(signal);
 return out.save({useObjectStreams:true});
}
