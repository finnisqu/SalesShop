import {describe,expect,it} from 'vitest';
import {reviewCadDraftRevisionEdits} from './cadTakeoffRevisionEditGuard';
import type {CadTakeoffRevision,CadRevisionTop} from './cadTakeoffRevisionPlan';

const island:CadRevisionTop=Object.freeze({
  layoutId:'layout-kitchen',areaId:'area-island',groupId:'group-island',
  pieceIds:Object.freeze(['island-section-a','island-section-b']),
  lengthIn:81.997,widthIn:25.5,count:2,
  seams:Object.freeze([{kind:'cut' as const,axis:'length' as const,offsetIn:31.247},
    {kind:'planned' as const,axis:'length' as const,offsetIn:44}]),
});
const vanity={...island,layoutId:'layout-bath',areaId:'area-bath',groupId:undefined,
  pieceIds:['vanity-top'],lengthIn:42,widthIn:22,count:1,seams:[]};
const drawingId='drawing-saved-123';
const doc=(tops:readonly CadRevisionTop[]=[island],revision=3):CadTakeoffRevision=>({
  drawingId,tops,revision,unsupportedCount:0,
});
type Input=Parameters<typeof reviewCadDraftRevisionEdits>[0];
type Link=Input['linkedRows'][number];
const linked=(top= island,current=top,rowId='quote-row-island',crmOnlyEdits:Link['crmOnlyEdits']='none')=>({
  rowId,provenance:{kind:'verified' as const,source:{
    drawingId,revision:3,layoutId:top.layoutId,pieceIds:[...top.pieceIds].reverse(),
  }},current,crmOnlyEdits,
});
const compare=(incoming=doc([island],4),linkedRows:Input['linkedRows']=[linked()],prior=doc(),quoteState:Input['quoteState']='draft')=>
  reviewCadDraftRevisionEdits({prior,incoming,quoteState,linkedRows});
const action=(incoming:CadTakeoffRevision, link=linked())=>{
  const result=compare(incoming,[link]);
  if(result.kind==='blocked')throw Error(result.reason);
  expect(result.rows).toHaveLength(1);
  return result.rows[0]?.action;
};

describe('offline three-way CAD revision edit review',()=>{
  it('preserves manual dimensions on a no-op resend and a later revision with unchanged CAD geometry',()=>{
    const link=linked(island,{...island,lengthIn:81.999});
    const result=compare(doc(),[link]);
    expect(result).toMatchObject({kind:'review',sameRevision:true,rows:[{action:'preserve-manual',rowId:link.rowId}]});
    expect(action(doc([island],4),link)).toBe('preserve-manual');
  });

  it('flags incompatible manual and CAD edits at .001-inch precision without inventing a merge',()=>{
    const note=Object.freeze({...island,lengthIn:81.999,note:'Private CRM note'});
    const candidate=doc([{...island,lengthIn:81.998}],4);
    const priorJSON=JSON.stringify([note,candidate]);
    const result=compare(candidate,[linked(island,note)]);
    expect(result).toMatchObject({kind:'review',rows:[{action:'conflict-change'}]});
    expect(JSON.stringify(result)).not.toContain(note.note);
    expect(JSON.stringify([note,candidate])).toBe(priorJSON);
    // Editing disjoint fields is still a conservative whole-row conflict.
    expect(action(doc([{...island,widthIn:26}],4),linked(island,note))).toBe('conflict-change');
  });

  it('distinguishes convergence from a CAD-only change and detects exact quantity or seam differences on one assembly',()=>{
    const exact={...island,lengthIn:81.998};
    expect(action(doc([exact],4),linked(island,exact))).toBe('already-matches');
    expect(action(doc([exact],4))).toBe('review-change');
    const latest={...island,seams:[{kind:'cut' as const,axis:'length' as const,offsetIn:31.248}]};
    expect(action(doc([latest],4),linked(island,{...island,count:3}))).toBe('conflict-change');
    expect(action(doc([latest],4))).toBe('review-change');
    expect(action(doc([island],4),linked(island,{...island,seams:[...island.seams!].reverse()}))).toBe('unchanged');
  });

  it('flags removal of rows with substantial CRM edits, private overrides, or unknown manual status',()=>{
    const removed=doc([],4);
    expect(action(removed)).toBe('review-removal');
    expect(action(removed,linked(island,{...island,count:3}))).toBe('conflict-removal');
    for(const mark of ['present','unknown'] as const){
      expect(action(removed,linked(island,island,'row-protected',mark))).toBe('conflict-removal');
    }
  });

  it('keeps manual prices, materials, titles, and unlinked CRM rows outside the comparison result',()=>{
    const privateCRM=Object.freeze({...island,unitPrice:438.325,material:'Private material',title:'Internal note'});
    const crmOnlyRow=Object.freeze({rowId:'crm-only-manual',unitPrice:12,title:'Warranty reserve'});
    const before=JSON.stringify([privateCRM,crmOnlyRow]);
    const result=compare(doc([{...island,widthIn:26},vanity],4),[linked(island,privateCRM,'quote-row-island','present')]);
    expect(result).toMatchObject({kind:'review',rows:expect.arrayContaining([
      {action:'review-addition',sourceKey:expect.any(String)},
      {action:'review-change',sourceKey:expect.any(String),rowId:'quote-row-island'},
    ])});
    expect(JSON.stringify(result)).not.toMatch(/unitPrice|438.325|Private material|Internal note|crm-only-manual|Warranty reserve/);
    expect(JSON.stringify([privateCRM,crmOnlyRow])).toBe(before);
  });

  it('requires complete, unique, verified associations and fails closed on stale lineage or membership',()=>{
    const valid=linked();
    for (const [links,reason] of [
      [[], 'missing-association'],
      [[{...valid,provenance:{kind:'unverified'}}], 'unverified-association'],
      [[valid,{...valid,rowId:'other-row'}], 'duplicate-association'],
      [[valid,linked(vanity,vanity,valid.rowId)], 'duplicate-association'],
      [[{...valid,provenance:{...valid.provenance,source:{...valid.provenance.source,revision:2}}}], 'stale-association'],
      [[{...valid,provenance:{...valid.provenance,source:{...valid.provenance.source,drawingId:'copied-other'}}}], 'stale-association'],
      [[{...valid,provenance:{...valid.provenance,source:{...valid.provenance.source,pieceIds:['piece-1']}}}], 'stale-association'],
      [[{...valid,provenance:{...valid.provenance,source:{...valid.provenance.source,pieceIds:['island-section-a']}}}], 'stale-association'],
    ] as const satisfies readonly (readonly [Input['linkedRows'],string])[]){
      expect(compare(doc([island,vanity],4),links,doc([island,vanity]))).toEqual({kind:'blocked',reason});
    }
  });

  it('protects issued or unsupported changes and rejects invalid current geometry or seams',()=>{
    expect(compare(doc([island],4),[],doc(),'not-draft')).toEqual({kind:'blocked',reason:'not-draft'});
    expect(compare({...doc([],4),unsupportedCount:1},[])).toEqual({kind:'blocked',reason:'unsupported-source'});
    const malformed={...island,seams:[{kind:'cut' as const,axis:'length' as const,offsetIn:200}]};
    expect(compare(doc([island],4),[linked(island,malformed)])).toEqual({kind:'blocked',reason:'invalid-current-measurements'});
  });
});
