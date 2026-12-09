// Fixture-only prospective boundary: there is no browser listener, worker,
// persistence, auth lookup, or existing wire version attached to this code.
import {readCadTakeoffSeams} from '../../src/services/cadTakeoffSeams';
import {cadRevisionMeasurementSignature,type CadTakeoffRevision,type CadRevisionTop} from '../../src/services/cadTakeoffRevisionPlan';
import {reviewCadDraftRevisionEdits} from '../../src/services/cadTakeoffRevisionEditGuard';

type LinkedRows=Parameters<typeof reviewCadDraftRevisionEdits>[0]['linkedRows'];
type FixtureContext=Readonly<{
  // These fields simulate inputs already resolved by a trusted local boundary;
  // none may be supplied by the CAD message. Strings are not authentication.
  source:'expected-direct-frame'|'untrusted';
  actor:{kind:'verified-fixture';userId:string;organizationId:string}|{kind:'unknown'};
  selection:{draftId:string;draftVersion:number;requestId:string};
  draft:Readonly<{
    id:string;
    ownerUserId:string;
    organizationId:string;
    version:number;
    state:'draft'|'issued';
    prior:CadTakeoffRevision;
    linkedRows:LinkedRows;
  }>|null;
  consumedRequestIds:ReadonlySet<string>;
}>;

type DataRecord=Record<string,unknown>;
const maxItems=1000;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const savedId=/^cad-drawing:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const namespace=(kind:string,value:unknown):value is string=>
  typeof value==='string' && value.length<=kind.length+101
  && value.startsWith(kind+':')
  && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(value.slice(kind.length+1));
const isCount=(value:unknown):value is number=>
  typeof value==='number' && Number.isSafeInteger(value) && value>=0;

// Copy exactly the allowed, enumerable own data properties. Do not invoke
// accessors or accept inherited fields. This deliberately is not a JSON parser.
function shape(value:unknown,required:readonly string[],optional:readonly string[]=[]):DataRecord|null{
  if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return null;
  const keys=Reflect.ownKeys(value);
  if(keys.length>required.length+optional.length)return null;
  const result:DataRecord=Object.create(null);
  for(const key of keys){
    if(typeof key!=='string'||(!required.includes(key)&&!optional.includes(key)))return null;
    const descriptor=Object.getOwnPropertyDescriptor(value,key);
    if(!descriptor?.enumerable||!Object.hasOwn(descriptor,'value'))return null;
    result[key]=descriptor.value;
  }
  return required.every(key=>Object.hasOwn(result,key)) ? result : null;
}
function list(value:unknown,minLength:number):unknown[]|null{
  if(!Array.isArray(value)||Object.getPrototypeOf(value)!==Array.prototype||
      value.length<minLength||value.length>maxItems||
      Reflect.ownKeys(value).length!==value.length+1)return null;
  const projected:unknown[]=[];
  for(let index=0;index<value.length;index++){
    const descriptor=Object.getOwnPropertyDescriptor(value,String(index));
    if(!descriptor?.enumerable||!Object.hasOwn(descriptor,'value'))return null;
    projected.push(descriptor.value);
  }
  return projected;
}

function snapshot(value:unknown):CadTakeoffRevision|null{
  const input=shape(value,['drawingId','revision','unsupportedCount','tops']);
  if(!input||typeof input.drawingId!=='string'||!savedId.test(input.drawingId)||
      !isCount(input.revision)||!isCount(input.unsupportedCount)||input.unsupportedCount>maxItems)return null;
  // Never infer a full deletion from no geometry. Allow an all-unsupported
  // source to be parsed only so the downstream guard can fail closed on it.
  const rows=list(input.tops,input.unsupportedCount>0?0:1);
  if(!rows)return null;
  const tops:CadRevisionTop[]=[];
  let members=0;
  let seams=0;
  for(const value of rows){
    const top=shape(value,['layoutId','areaId','pieceIds','lengthIn','widthIn','count'],['groupId','seams']);
    if(!top||!namespace('cad-layout',top.layoutId)||
        !(namespace('cad-area',top.areaId)||top.areaId==='cad-area-none')||
        (Object.hasOwn(top,'groupId')&&!namespace('cad-group',top.groupId))||
        typeof top.lengthIn!=='number'||typeof top.widthIn!=='number'||!isCount(top.count))return null;

    const ids=list(top.pieceIds,1);
    if(!ids||!ids.every((id):id is string=>namespace('cad-piece',id))||(members+=ids.length)>maxItems)return null;

    const seamRows=Object.hasOwn(top,'seams')?list(top.seams,1):null;
    if((Object.hasOwn(top,'seams')&&!seamRows)||(seams+=seamRows?.length??0)>maxItems)return null;
    const seamData=seamRows?.map(row=>shape(row,['kind','axis','offsetIn']));
    const geometry=seamData?readCadTakeoffSeams(seamData.map(row=>row?{...row}:null),top.lengthIn,top.widthIn):null;
    if(seamData&&!geometry)return null;

    const measured:CadRevisionTop={
      layoutId:top.layoutId,areaId:top.areaId,pieceIds:ids,
      lengthIn:top.lengthIn,widthIn:top.widthIn,count:top.count,
      ...(typeof top.groupId==='string'?{groupId:top.groupId}:{}),
      ...(geometry?{seams:geometry}:{}),
    };
    if(!cadRevisionMeasurementSignature(measured))return null;
    tops.push(measured);
  }
  return {drawingId:input.drawingId,revision:input.revision,unsupportedCount:input.unsupportedCount,tops};
}

export function reviewFixtureCadRevision(message:unknown,context:FixtureContext){
  const blocked=(reason:string)=>({kind:'blocked' as const,reason});
  const {source,actor,selection,draft,consumedRequestIds}=context;
  // Avoid disclosing draft existence, status, or measurements before actor scope.
  if(source!=='expected-direct-frame'||actor.kind!=='verified-fixture'||!draft||
      !actor.userId||!actor.organizationId||draft.ownerUserId!==actor.userId||
      draft.organizationId!==actor.organizationId||draft.id!==selection.draftId){
    return blocked('unavailable');
  }
  if(draft.state!=='draft')return blocked('not-draft');
  if(draft.version!==selection.draftVersion)return blocked('stale-draft');

  const envelope=shape(message,['requestId','snapshot']);
  if(!envelope||typeof envelope.requestId!=='string'||!uuid.test(envelope.requestId))return blocked('invalid-message');
  if(envelope.requestId!==selection.requestId)return blocked('unknown-request');
  if(consumedRequestIds.has(envelope.requestId))return blocked('replayed-request');
  const incoming=snapshot(envelope.snapshot);
  if(!incoming)return blocked('invalid-message');

  // This only *consults* synthetic replay and ownership state. It cannot
  // reserve a request, reauthorize an apply, or modify a draft.
  return reviewCadDraftRevisionEdits({prior:draft.prior,incoming,linkedRows:draft.linkedRows,quoteState:'draft'});
}
