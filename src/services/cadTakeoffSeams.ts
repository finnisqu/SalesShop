import type {QuoteTakeoffSeam} from '../types/quote';

export const MAX_CAD_SEAMS=1000;
/** Strict bounded allowlist. Offset starts at the piece's CAD-local left/top. */
export function readCadTakeoffSeams(raw:unknown,length:number,width:number):QuoteTakeoffSeam[]|null{
 if(!Array.isArray(raw)||!raw.length||raw.length>MAX_CAD_SEAMS)return null;
 const seen=new Set<string>(),seams:QuoteTakeoffSeam[]=[];
 for(const value of raw){
  if(!value||typeof value!=='object'||Array.isArray(value)||
    Object.keys(value).length!==3||!['kind','axis','offsetIn'].every(k=>Object.hasOwn(value,k)))return null;
  const {kind,axis,offsetIn}=value as Record<string,unknown>;
  if((kind!=='planned'&&kind!=='cut')||(axis!=='length'&&axis!=='width')||
    typeof offsetIn!=='number'||!Number.isFinite(offsetIn)||offsetIn<=0||
    offsetIn>=(axis==='length'?length:width))return null;
  const key=axis+':'+offsetIn;
  if(seen.has(key))return null;
  seen.add(key);seams.push({kind,axis,offsetIn});
 }
 return seams;
}

export function cadTakeoffSeamLabel(seam:QuoteTakeoffSeam):string{
 return `${seam.kind==='cut'?'Cut':'Planned'}: ${seam.offsetIn}″ from ${seam.axis==='length'?'left':'top'}`;
}
