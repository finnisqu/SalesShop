import {scopedStorageKey} from '../lib/developerPlayground';
import {normalizeMailbox} from './emailThreadLinks359a';
import {
 emptyProjectAction, makeProjectAction, PROJECT_ACTION_LIMIT, PROJECT_ACTION_TITLE_LIMIT,
 validActionDate, type ProjectAction,
} from './projectActions';

const months='january february march april may june july august september october november december'.split(' ');
const monthPattern=months.map(month=>month.length===3?month:month+'|'+month.slice(0,3)).join('|');

/** Only suggest a single explicit, complete date from the current message, not
 * quoted/forwarded content. This never makes a promise out of a date mention. */
export function suggestEmailMilestone(subject:string,latestText:string) {
 const title=subject.replace(/^(?:(?:re|fw|fwd):\s*)+/i,'').replace(/\s+/g,' ').trim()
  .slice(0,PROJECT_ACTION_TITLE_LIMIT);
 const dates=new Set<string>();
 const add=(year:string,month:string,day:string)=>{
  const value=year+'-'+month.padStart(2,'0')+'-'+day.padStart(2,'0');
  if(validActionDate(value))dates.add(value);
 };
 // Treat header-style forwarding and original-message markers as quotation
 // boundaries. Ignore simple quoted lines even above the first boundary.
 const body=latestText.slice(0,8000)
  .split(/^(?:\s*(?:-{2,}\s*(?:original message|forwarded message)\b|begin forwarded message:|on .{0,250} wrote:|from:\s))/im)[0]
  .split(/\r?\n/).filter(line=>!line.trimStart().startsWith('>')).join('\n');
 const text=subject.slice(0,240)+'\n'+body;
 for(const [,y,m,d] of text.matchAll(/\b(20\d\d)-(\d{2})-(\d{2})\b/g))add(y,m,d);
 for(const [,m,d,y] of text.matchAll(/\b(\d{1,2})\/(\d{1,2})\/(20\d\d)\b/g)){
  if(Number(d)>12||Number(m)===Number(d))add(y,m,d);
 }
 for(const [,m,d,y] of text.matchAll(new RegExp(
  '\\b('+monthPattern+')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d\\d)\\b','gi'))) {
  add(y,String(months.findIndex(month=>month.startsWith(m.toLowerCase()))+1),d);
 }
 return {title,dueDate:dates.size===1?[...dates][0]:''};
}

const idPattern=/^[A-Za-z0-9_-]{3,128}$/;
const uuidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
type Ref={dealId:string;actionId:string;threadId:string};
const key=(scope:string,mailbox:string)=>
 scopedStorageKey('salesshop-gmail-milestone-links-v1:'+scope+':'+normalizeMailbox(mailbox));
function validRef(value:unknown):value is Ref {
 if(!value||typeof value!=='object')return false;
 const row=value as Partial<Ref>;
 return typeof row.dealId==='string'&&row.dealId.length>0&&row.dealId.length<=200&&
  typeof row.actionId==='string'&&uuidPattern.test(row.actionId)&&
  typeof row.threadId==='string'&&idPattern.test(row.threadId);
}
function refs(scope:string,mailbox:string):Ref[]{
 try{
  const input:unknown=JSON.parse(localStorage.getItem(key(scope,mailbox))??'[]');
  return Array.isArray(input)?input.filter(validRef).slice(-1000)
   .map(({dealId,actionId,threadId})=>({dealId,actionId,threadId})):[];
 }catch{return [];}
}
export function linkedEmailMilestone(scope:string,mailbox:string,dealId:string,threadId:string){
 return refs(scope,mailbox).find(row=>row.dealId===dealId&&row.threadId===threadId)?.actionId;
}
export function rememberEmailMilestone(scope:string,mailbox:string,ref:Ref) {
 if(!validRef(ref))throw new Error('The browser could not save the source link.');
 // Browser-only reference. No subject, snippet, recipients, token, email
 // body or Gmail ID is written to the shared milestone document.
 const rows=refs(scope,mailbox).filter(row=>row.dealId!==ref.dealId||
  (row.actionId!==ref.actionId&&row.threadId!==ref.threadId));
 const {dealId,actionId,threadId}=ref;
 localStorage.setItem(key(scope,mailbox),JSON.stringify([...rows,{dealId,actionId,threadId}].slice(-1000)));
}
export function gmailMilestoneSources(scope:string,mailbox:string,dealId:string){
 const sources=new Map<string,string>();
 const url=new URL('https://mail.google.com/mail/');
 for(const ref of refs(scope,mailbox))if(ref.dealId===dealId){
  url.searchParams.set('authuser',normalizeMailbox(mailbox));
  url.hash='all/'+ref.threadId;
  sources.set(ref.actionId,url.href);
 }
 return sources;
}

export function prepareEmailMilestone(rows:readonly ProjectAction[],input:{
 actionId:string;title:string;dueDate:string;linkedId?:string;
}):{id:string;rows:ProjectAction[]} {
 const {actionId,title,dueDate,linkedId}=input;
 if(!validActionDate(dueDate))throw new Error('Enter a valid due date.');
 const existingSource=linkedId&&rows.find(row=>row.id===linkedId);
 if(existingSource&&existingSource.id!==actionId)
  throw new Error('This conversation is already linked to a milestone on this deal.');
 if(actionId){
  const row=rows.find(candidate=>candidate.id===actionId);
  if(!row||row.completed)throw new Error('Choose an open milestone.');
  if(!dueDate||row.dueDate===dueDate)throw new Error('Enter a different due date.');
  return {id:row.id,rows:rows.map(item=>item.id===row.id?{...item,dueDate}:item)};
 }
 const clean=title.trim();
 if(!clean||clean.length>PROJECT_ACTION_TITLE_LIMIT)throw new Error('Enter a milestone title.');
 if(rows.some(row=>row.group==='project'&&row.title.toLowerCase()===clean.toLowerCase()))
  throw new Error('A General milestone already has that title. Select it to update its date.');
 if(rows.length>=PROJECT_ACTION_LIMIT)throw new Error('This checklist is full.');
 const row=makeProjectAction({...emptyProjectAction,title:clean,dueDate});
 return {id:row.id,rows:[...rows,row]};
}
