import type {Activity,Company,Contact,Project,ActivityMetadata} from '../types/crm';
import type {Quote} from '../types/quote';
import {activityRelations} from './activityRelations';
import {companyRelationship,isOurCompany,type CompanyRelationship} from './companyRelationship';

export type ActivityMethodFilter='all'|NonNullable<ActivityMetadata['interactionMethod']>;
export type ActivityAudienceFilter='all'|CompanyRelationship|'internal'|'unlinked';
export type ActivityKindFilter='all'|'interactions'|'system';
export interface ActivityLogFilters {
 method:ActivityMethodFilter;audience:ActivityAudienceFilter;kind:ActivityKindFilter;
 period:'all'|'7'|'30'|'90';
}
export const DEFAULT_ACTIVITY_LOG_FILTERS:ActivityLogFilters={
 method:'all',audience:'all',kind:'all',period:'all',
};
const interaction=(activity:Activity)=>Boolean(activity.metadata?.interactionMethod)||
 activity.type==='manual-touchpoint'||activity.type==='notebook-touchpoint'||
 (activity.type==='quote-sent'&&activity.metadata?.externalQuoteSent===true);
// One index per filtering pass, not four full collection scans for every
// activity. The caller supplies only the quotes already visible to this view.
function createActivityAudienceResolver(companies:readonly Company[],
 contacts:readonly Contact[],projects:readonly Project[],quotes:readonly Quote[],
 isInternal:(contact:Contact)=>boolean){
 const byCompany=new Map(companies.map(c=>[c.id,c]));
 const byPerson=new Map(contacts.map(c=>[c.id,c]));
 const byDeal=new Map(projects.map(p=>[p.id,p]));
 const byQuote=new Map(quotes.map(q=>[q.id,q]));
 const internalByPerson=new Map<string,boolean>();
 return (activity:Activity):Set<ActivityAudienceFilter>=>{
  const found=new Set<ActivityAudienceFilter>();
  for(const link of activityRelations(activity)){
   const person=link.type==='contact'?byPerson.get(link.id):undefined;
   if(person){
    if(!internalByPerson.has(person.id))internalByPerson.set(person.id,isInternal(person));
    if(internalByPerson.get(person.id))found.add('internal');
   }
   const companyId=link.type==='company'?link.id:
    person?.companyId??(link.type==='project'?byDeal.get(link.id)?.companyId:
    link.type==='quote'?byQuote.get(link.id)?.companyId:undefined);
   const company=companyId?byCompany.get(companyId):undefined;
   if(company)found.add(isOurCompany(company)?'internal':companyRelationship(company));
  }
  if(!found.size)found.add('unlinked');
  return found;
 };
}
export function activityAudience(activity:Activity,companies:readonly Company[],
 contacts:readonly Contact[],projects:readonly Project[],quotes:readonly Quote[],
 isInternal:(contact:Contact)=>boolean):Set<ActivityAudienceFilter>{
 return createActivityAudienceResolver(companies,contacts,projects,quotes,isInternal)(activity);
}

/** Build a predicate for a single in-memory history filter/snapshot. Do not
 * retain it across new records or identity changes. Keep 'all' cheap. */
export function createActivityFilterPredicate(filters:ActivityLogFilters,
 companies:readonly Company[],contacts:readonly Contact[],projects:readonly Project[],
 quotes:readonly Quote[],isInternal:(contact:Contact)=>boolean,now=new Date()):(activity:Activity)=>boolean{
 const {kind,method,period,audience}=filters;
 const resolveAudience=audience==='all'?undefined:
  createActivityAudienceResolver(companies,contacts,projects,quotes,isInternal);
 const end=now.getTime();
 const start=period==='all'?undefined:end-Number(period)*86400000;
 return activity=>{
  const manual=interaction(activity);
  if(kind==='interactions'&&!manual)return false;
  if(kind==='system'&&manual)return false;
  if(method!=='all'&&activity.metadata?.interactionMethod!==method)return false;
  if(start!==undefined){
   const occurred=Date.parse(activity.occurredAt);
   if(!Number.isFinite(occurred)||occurred<start||occurred>end)return false;
  }
  if(audience!=='all'&&!resolveAudience?.(activity).has(audience))return false;
  return true;
 };
}
export function matchesActivityFilters(activity:Activity,filters:ActivityLogFilters,
 companies:readonly Company[],contacts:readonly Contact[],projects:readonly Project[],
 quotes:readonly Quote[],isInternal:(contact:Contact)=>boolean,now=new Date()):boolean{
 return createActivityFilterPredicate(filters,companies,contacts,projects,quotes,isInternal,now)(activity);
}
