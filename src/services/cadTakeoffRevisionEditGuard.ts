import {
  cadRevisionMeasurementSignature,cadRevisionTopKey,planCadTakeoffRevision,
  type CadRevisionTopMeasurements,type CadTakeoffRevision,type CadTakeoffRevisionPlan,
} from './cadTakeoffRevisionPlan';

type SourceClaim=Readonly<{
  drawingId:string;
  revision:number;
  layoutId:string;
  pieceIds:readonly string[];
}>;

// A future trusted local adapter must establish the verified precondition.
// This marker is not authorization and must never be read from CAD or a quote
// client payload. This prototype cannot retrieve or validate real records.
type DraftLink=Readonly<{
  rowId:string;
  provenance:{kind:'verified';source:SourceClaim}|{kind:'unverified'};
  current:CadRevisionTopMeasurements;
  // An adapter reports presence of CRM-only edits, never their private values.
  crmOnlyEdits:'none'|'present'|'unknown';
}>;
type ReviewAction='unchanged'|'preserve-manual'|'review-addition'|'review-change'|'review-removal'|
  'already-matches'|'conflict-change'|'conflict-removal';
type ReviewRow=Readonly<{action:ReviewAction;sourceKey:string;rowId?:string}>;
type AssociationError='unverified-association'|'stale-association'|'duplicate-association'|
  'missing-association'|'invalid-current-measurements';
type PlanError=Extract<CadTakeoffRevisionPlan,{kind:'blocked'}>['reason'];
type DraftRevisionGuard=
  | {kind:'blocked';reason:AssociationError|PlanError}
  | {kind:'review';sameRevision:boolean;rows:readonly ReviewRow[]};

/**
 * Read-only three-way classification for an owned draft with resolved source
 * links. Unlinked CRM-only rows are not input and are never proposed for removal.
 * Does not choose a merge, store metadata, change prices, or update quote rows.
 */
export function reviewCadDraftRevisionEdits(input:{
  prior:CadTakeoffRevision;
  incoming:CadTakeoffRevision;
  quoteState:'draft'|'not-draft';
  linkedRows:readonly DraftLink[];
}):DraftRevisionGuard {
  const {prior,incoming,quoteState,linkedRows}=input;
  const plan=planCadTakeoffRevision(prior,incoming,quoteState);
  if(plan.kind==='blocked')return plan;

  if(!Array.isArray(linkedRows)||linkedRows.length>1000)return {kind:'blocked',reason:'invalid-source'};
  const priorKeys=new Set(plan.entries.filter(row=>row.before).map(row=>row.key));
  const linked=new Map<string,{rowId:string;signature:string;protectRemoval:boolean}>();
  const rowIds=new Set<string>();
  let seamCount=0;
  for(const link of linkedRows){
    if(!link||typeof link!=='object')return {kind:'blocked',reason:'unverified-association'};
    const {rowId,provenance,current,crmOnlyEdits}=link;
    if(provenance?.kind!=='verified'||!provenance.source||
        typeof rowId!=='string'||!rowId.trim()||rowId.length>128){
      return {kind:'blocked',reason:'unverified-association'};
    }
    const {source}=provenance;
    const key=cadRevisionTopKey(source.layoutId,source.pieceIds);
    if(!key||source.drawingId!==prior.drawingId||source.revision!==prior.revision||!priorKeys.has(key)){
      return {kind:'blocked',reason:'stale-association'};
    }
    if(rowIds.has(rowId)||linked.has(key))return {kind:'blocked',reason:'duplicate-association'};
    const signature=cadRevisionMeasurementSignature(current);
    if(!signature||(seamCount+=current.seams?.length??0)>1000)return {kind:'blocked',reason:'invalid-current-measurements'};
    rowIds.add(rowId);
    linked.set(key,{rowId,signature,protectRemoval:crmOnlyEdits!=='none'});
  }
  if(linked.size!==priorKeys.size)return {kind:'blocked',reason:'missing-association'};

  const rows:ReviewRow[]=[];
  for(const {key,change,before,after} of plan.entries){
    if(change==='added'){
      rows.push({action:'review-addition',sourceKey:key});
      continue;
    }
    const bound=linked.get(key);
    // A stale/missing link must never be guessed from names or dimensions.
    if(!bound||!before)return {kind:'blocked',reason:'missing-association'};
    const edited=bound.signature!==cadRevisionMeasurementSignature(before);
    const action:ReviewAction=change==='unchanged'
      ? (edited?'preserve-manual':'unchanged')
      : change==='removed'
        ? (edited||bound.protectRemoval?'conflict-removal':'review-removal')
        : edited
          ? (after&&bound.signature===cadRevisionMeasurementSignature(after)?'already-matches':'conflict-change')
          : 'review-change';
    rows.push({action,sourceKey:key,rowId:bound.rowId});
  }
  return {kind:'review',sameRevision:plan.kind==='same-revision',rows};
}
