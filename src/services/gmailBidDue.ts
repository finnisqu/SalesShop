import type {GmailThreadSummary} from './gmailRead359a';

const invitation=/\b(?:itb|invitation\s+to\s+bid|invited\s+to\s+bid|invite\s+to\s+bid|bid\s+invite|bid\s+invitation|bid(?:s)?\s+due|bid\s+(?:deadline|cutoff)|proposal(?:s)?\s+due)\b/i;
const lead=/^(?:(?:re|fwd?)\s*:\s*)*(?:\[(?:itb|invitation to bid)\]\s*|(?:itb|invitation to bid|invite to bid|bid invite|bid invitation|bid(?:s)? due|proposal(?:s)? due)\s*[:–—|-]\s*)?/i;
const months='Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const monthNames=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const dayToken='(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}(?:/\\d{4})?(?![/\\d])|(?:'+months+
 ')\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)';
const cutoffRegex=new RegExp(
 '\\b(?:bids?\\s+(?:are\\s+)?(?:due|deadline|cutoff)(?:\\s+date)?|proposals?\\s+(?:are\\s+)?due|bid\\s+closing|due\\s+date)' +
 '\\s*[:–—=-]?\\s*(?:(?:by|on|before)\\s+)?(?:(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?),?\\s+)?' +
 '('+dayToken+')(?:\\s*(?:,?\\s*at\\s+|,\\s*|\\s+)' +
 '(noon|midnight|(?:1[0-2]|0?[1-9])(?::[0-5]\\d)?\\s*[ap]\\.?m\\.?|(?:[01]?\\d|2[0-3]):[0-5]\\d)(?:\\s+(ET|EST|EDT|CT|CST|CDT|MT|MST|MDT|PT|PST|PDT|UTC)\\b)?)?','gi');
const gcRegex=/\b(?:GC|General Contractor)\s*:\s*([^\n|;•]{2,90}?)(?=\s+(?:Bid|Due|Proposal|Project)\b|[\n|;•]|$)/i;
const explicitProject=/\bProject(?:\s+name)?\s*:\s*([^\n|;•]{2,140}?)(?=\s+(?:Bid|Due|GC|General Contractor|Proposal)\b|[\n|;•]|$)/i;

export type GmailBidCutoff={date:string;sourceText:string;inferredYear:boolean};
export type GmailBidCandidate={
 thread:GmailThreadSummary;
 project:string|null;
 projectKey:string;
 gc:string|null;
 sender:string;
 cutoffs:GmailBidCutoff[];
};

function normalized(value:string){
 return value.replace(/\s+/g,' ').trim();
}
function keyFor(value:string){
 return normalized(value.normalize('NFKC').replace(/[\s\p{P}]+/gu,' ')).toLowerCase();
}

export function validGmailBidDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!/^20\d\d/.test(value))return false;
 const stamp=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===value;
}
function resolveDay(value:string,reference:string):{date:string;inferredYear:boolean}|null{
 let year:number|undefined,month:number,day:number;
 if(/^\d{4}-\d{2}-\d{2}$/.test(value)){
  return validGmailBidDate(value)?{date:value,inferredYear:false}:null;
 }
 const numeric=value.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
 if(numeric){
  month=Number(numeric[1]);day=Number(numeric[2]);year=numeric[3]?Number(numeric[3]):undefined;
  // Without a written month, 3/4 can mean March 4 or April 3.
  if(month<=12&&day<=12&&month!==day)return null;
 }else{
  const written=value.match(/^([A-Za-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i);
  if(!written)return null;
  month=monthNames.indexOf(written[1].slice(0,3).toLowerCase())+1;
  day=Number(written[2]);year=written[3]?Number(written[3]):undefined;
 }
 const asDate=(y:number)=>y+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
 if(year){
  const date=asDate(year);
  return validGmailBidDate(date)?{date,inferredYear:false}:null;
 }
 const received=Date.parse(reference);
 if(!Number.isFinite(received)||new Date(received).getUTCFullYear()<2000)return null;
 const referenceYear=new Date(received).getUTCFullYear();
 const candidates=[referenceYear-1,referenceYear,referenceYear+1].map(asDate).filter(validGmailBidDate);
 // Nearest calendar occurrence keeps late-December invitations with January
 // deadlines in the following year, but it remains visibly a suggestion.
 const best=candidates.sort((a,b)=>Math.abs(Date.parse(a)-received)-Math.abs(Date.parse(b)-received))[0];
 return best?{date:best,inferredYear:true}:null;
}

function cutoffCandidates(text:string,reference:string):GmailBidCutoff[]{
 const byEvidence=new Map<string,GmailBidCutoff>();
 for(const match of text.matchAll(cutoffRegex)){
  const day=resolveDay(match[1],reference);
  if(!day)continue;
  const time=[match[2],match[3]].filter(Boolean).join(' ');
  const key=day.date+'|'+time.toLowerCase().replace(/[.\s]/g,'');
  byEvidence.set(key,{...day,sourceText:normalized(match[0])});
  if(byEvidence.size===6)break;
 }
 return [...byEvidence.values()];
}

export function gmailBidDueCandidates(threads:readonly GmailThreadSummary[]):GmailBidCandidate[]{
 return threads.flatMap((thread):GmailBidCandidate[]=>{
  const subject=thread.subject.slice(0,400);
  const snippet=thread.snippet.slice(0,260);
  if(!invitation.test(subject)&&!invitation.test(snippet))return [];
  const name=normalized(explicitProject.exec(snippet)?.[1]??subject.replace(lead,'')
   .split(/\s+[|–—-]\s+(?:bids?\s+(?:are\s+)?due|proposals?\s+due)/i)[0])
   .replace(/^[\s:;|–—-]+|[\s:;|–—-]+$/g,'');
  const project=name&&!/^(?:itb|invitation to bid|bid invite|bid invitation|bid due|proposal due|\(no subject\))$/i.test(name)
   ?name.slice(0,180):null;
  const sender=normalized(thread.from.split('<')[0]).replace(/^["']|["']$/g,'')||
   normalized(thread.from)||'Unknown sender';
  const gc=gcRegex.exec(snippet)?.[1];
  // Subject and snippet are deliberately searched independently. Never attach
  // a date at the start of the snippet to a "Bid due" at the end of the subject.
  const cutoffs=new Map<string,GmailBidCutoff>();
  for(const cutoff of [subject,snippet].flatMap(text=>cutoffCandidates(text,thread.date))){
   const key=cutoff.date+'|'+cutoff.sourceText.toLowerCase();
   cutoffs.set(key,cutoff);
  }
  return [{thread,project,projectKey:(project?keyFor(project):'')||'thread:'+thread.id,
   gc:gc?normalized(gc):null,sender:sender.slice(0,120),cutoffs:[...cutoffs.values()]}];
 });
}
