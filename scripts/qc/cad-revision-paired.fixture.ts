import {describe,expect,it} from 'vitest';
import {createEmptyLayout} from '@cad-review/domain/project';
import {createPiece,prepareFabricationSplit} from '@cad-review/domain/pieces';
import {measureSavedDrawingRevision} from '@cad-review/browser/sales-shop-revision-measurements';
import {buildTakeoffRequest} from '@cad-review/browser/sales-shop-takeoff';
import {planCadTakeoffRevision} from '../../src/services/cadTakeoffRevisionPlan';
import {reviewFixtureCadRevision} from './cad-revision-boundary';

const drawing='a1234567-1234-1234-1234-123456789012';
const copied='b1234567-1234-1234-1234-123456789012';
const identity={savedEntryId:drawing,revision:3};
const layout={...createEmptyLayout({id:'kitchen-native',name:'PRIVATE_LAYOUT_LABEL',firstAreaId:'tops-native'}),quantity:2};
const island={...createPiece(layout,'rectangle'),id:'island-native',name:'PRIVATE_PIECE_LABEL',w:81.997,h:25.5,areaId:'tops-native'};
const side={...island,id:'side-native',name:'PRIVATE_SIDE_LABEL',w:25.5,h:22};
const added={...side,id:'vanity-native',w:42,h:22};
const file=(pieces:unknown[])=>({project:{meta:{name:'PRIVATE_JOB_NAME',notes:'PRIVATE_DRAWING_NOTES'},layouts:[{...layout,pieces}]}});
const measured=(pieces:unknown[],revision=3,id=drawing)=>{
  const snapshot=measureSavedDrawingRevision(file(pieces),drawing,{savedEntryId:id,revision});
  if(!snapshot)throw new Error('Expected a saved revision');
  // Only an offline serialization seam. Never registers a runtime sender or
  // listener, and deliberately does not pick a new protocol/version name.
  return JSON.parse(JSON.stringify(snapshot)) as NonNullable<typeof snapshot>;
};
const split=(offset:number)=>{
  const source={...island,pieceSeams:[{id:'saw',orientation:'vertical' as const,reference:'left' as const,offset}]};
  let id=0;
  const result=prepareFabricationSplit({...layout,pieces:[source]},island.id,'saw',kind=>kind+'-'+ ++id);
  if(!result.ok)throw new Error(result.reason);
  return result.plan.pieces;
};

describe('offline CAD Lite → SalesShop saved revision comparison',()=>{
  it('passes only measurements and durable IDs through JSON; the existing v3 still uses positional IDs',()=>{
    const saved=measured(split(31.247));
    expect(Object.keys(saved).sort()).toEqual(['drawingId','revision','tops','unsupportedCount']);
    expect(saved.tops).toHaveLength(1);
    expect(Object.keys(saved.tops[0]).sort()).toEqual(['areaId','count','groupId','layoutId','lengthIn','pieceIds','seams','widthIn']);
    expect(Object.keys(saved.tops[0].seams![0]).sort()).toEqual(['axis','kind','offsetIn']);
    expect(saved.tops[0]).toMatchObject({layoutId:'cad-layout:kitchen-native',areaId:'cad-area:tops-native',
      lengthIn:81.997,widthIn:25.5,count:2,seams:[{kind:'cut',axis:'length',offsetIn:31.247}]});
    expect(saved.tops[0].pieceIds).toHaveLength(2);
    expect(saved.tops[0].groupId).toMatch(/^cad-group:/);
    expect(Object.keys(measured([island]).tops[0])).not.toContain("groupId");
    expect(JSON.stringify(saved)).not.toMatch(/PRIVATE|price|customer|owner/);
    const v3=buildTakeoffRequest(file([island,side]),drawing,identity,true).message;
    expect(v3.layouts[0].areas[0].pieces.map(piece=>piece.id)).toEqual(['piece-1','piece-2']);
    expect(JSON.stringify(v3)).not.toContain('island-native');
  });

  it('distinguishes a reorder/no-op resend, advances a reorder-only revision without additions, and finds a .001-inch change',()=>{
    const prior=measured([island,side]);
    expect(planCadTakeoffRevision(prior,measured([side,island]),'draft')).toMatchObject({
      kind:'same-revision',entries:[{change:'unchanged'},{change:'unchanged'}],
    });
    expect(planCadTakeoffRevision(prior,measured([side,island],4),'draft')).toMatchObject({
      kind:'review',entries:[{change:'unchanged'},{change:'unchanged'}],
    });
    const revised=measured([{...island,w:81.998},added],4);
    const result=planCadTakeoffRevision(prior,revised,'draft');
    if(result.kind==='blocked')throw Error(result.reason);
    expect(result.entries.map(row=>row.change).sort()).toEqual(['added','changed','removed']);
    expect(result.entries.find(row=>row.change==='changed')).toMatchObject({
      before:{lengthIn:81.997,count:2},after:{lengthIn:81.998,count:2},
    });
    expect(planCadTakeoffRevision(prior,measured([{...island,w:81.998},side]),'draft')).toEqual({
      kind:'blocked',reason:'conflicting-revision',
    });
    expect(planCadTakeoffRevision(revised,prior,'draft')).toEqual({kind:'blocked',reason:'older-revision'});
  });

  it('compares a changed seam on an intact assembly as one changed top at the same size and count',()=>{
    const prior=measured(split(31.247));
    const moved=measured(split(32.123).reverse(),4);
    const result=planCadTakeoffRevision(prior,moved,'draft');
    expect(result).toMatchObject({kind:'review',entries:[{
      change:'changed',
      before:{lengthIn:81.997,count:2,seams:[{offsetIn:31.247}]},
      after:{lengthIn:81.997,count:2,seams:[{offsetIn:32.123}]},
    }]});
    expect(moved.tops[0].pieceIds).toEqual(prior.tops[0].pieceIds);
  });

  it('does not auto-match a whole top to a newly split assembly',()=>{
    const result=planCadTakeoffRevision(measured([island]),measured(split(31.247),4),'draft');
    if(result.kind==='blocked')throw Error(result.reason);
    expect(result.entries.map(row=>row.change).sort()).toEqual(['added','removed']);
    expect(result.entries.filter(x=>x.after)).toHaveLength(1);
    expect(result.entries.find(x=>x.after)?.after?.count).toBe(2);
  });

  it('blocks issued quotes, Save a Copy, working drawings, and incomplete geometry',()=>{
    const prior=measured([island,side]);
    expect(planCadTakeoffRevision(prior,measured([island,side],4),'not-draft')).toEqual({kind:'blocked',reason:'not-draft'});
    expect(planCadTakeoffRevision(prior,measured([island,side],0,copied),'draft')).toEqual({kind:'blocked',reason:'different-drawing'});
    expect(measureSavedDrawingRevision(file([island]),drawing,{savedEntryId:drawing,revision:null})).toBeNull();
    const unsupported=measured([{...island,cornerRadii:{tl:1,tr:0,br:0,bl:0}},side],4);
    expect(unsupported.unsupportedCount).toBe(1);
    expect(planCadTakeoffRevision(prior,unsupported,'draft')).toEqual({kind:'blocked',reason:'unsupported-source'});
  });

  it('does not take a real quote, prices, or manual edits as input and does not mutate a fixture draft',()=>{
    const draft=Object.freeze({title:'Private example',unitPrice:42,manualLength:84});
    const prior=measured([island]);
    const incoming=measured([{...island,w:82}],4);
    const before=JSON.stringify([draft,prior,incoming]);
    // No real-quote adapter or manual-edit conflict policy in this batch.
    const result=planCadTakeoffRevision(prior,incoming,'draft');
    expect(result).toMatchObject({kind:'review',entries:[{change:'changed'}]});
    expect(JSON.stringify([draft,prior,incoming])).toBe(before);
    expect(JSON.stringify(result)).not.toMatch(/Private example|unitPrice|manualLength/);
  });
});

import {reviewCadDraftRevisionEdits} from '../../src/services/cadTakeoffRevisionEditGuard';

it('offline real split measurements do not replace a manual CRM change or remove priced assemblies',()=>{
  const prior=measured([...split(31.247),side]);
  const cluster=prior.tops.find(top=>top.pieceIds.length===2)!;
  const rowId='draft-seamed-assembly';
  const current={...cluster,count:3,unitPrice:820.13};
  const linkedRows=prior.tops.map(top=>({
    rowId:top===cluster?rowId:'unrelated-side-row',
    provenance:{kind:'verified' as const,source:{
      drawingId:prior.drawingId,revision:prior.revision,layoutId:top.layoutId,pieceIds:top.pieceIds,
    }},
    current:top===cluster?current:top,crmOnlyEdits:top===cluster?'present' as const:'none' as const,
  }));
  const input={prior,linkedRows,quoteState:'draft' as const};
  const check=(result:ReturnType<typeof reviewCadDraftRevisionEdits>,action:string)=>{
    if(result.kind==='blocked')throw Error(result.reason);
    expect(result.rows.map(({action,rowId})=>({action,rowId}))).toEqual([
      {action,rowId},{action:'unchanged',rowId:'unrelated-side-row'},
    ]);
  };
  check(reviewCadDraftRevisionEdits({...input,incoming:measured([side,...split(31.247).reverse()],4)}),'preserve-manual');
  const moved=reviewCadDraftRevisionEdits({...input,incoming:measured([...split(32.123),side],4)});
  check(moved,'conflict-change');
  const removed=reviewCadDraftRevisionEdits({...input,incoming:measured([side],4)});
  check(removed,'conflict-removal');
  // The CAD measurement source does not emit an empty revision today.
  expect(()=>measured([],4)).toThrow('There are no countertop pieces to send.');
  expect(current).toMatchObject({count:3,unitPrice:820.13});
  expect(JSON.stringify([moved,removed])).not.toMatch(/820.13|unitPrice/);
});

it('real CAD measured data passes the prospective boundary and private source text does not',()=>{
  const prior=measured(split(31.247));
  const incoming=measured(split(32.123),4);
  const [top]=prior.tops;
  const requestId='ffeeddcc-1234-1234-1234-123456789012';
  const result=reviewFixtureCadRevision({requestId,snapshot:incoming},{
    source:'expected-direct-frame',
    actor:{kind:'verified-fixture',userId:'fixture-owner',organizationId:'fixture-organization'},
    selection:{draftId:'fixture-draft',draftVersion:2,requestId},
    draft:{
      id:'fixture-draft',ownerUserId:'fixture-owner',organizationId:'fixture-organization',
      version:2,state:'draft',prior,
      linkedRows:[{rowId:'fixture-assembly-row',provenance:{kind:'verified',source:{
        drawingId:prior.drawingId,revision:prior.revision,layoutId:top.layoutId,pieceIds:top.pieceIds,
      }},current:top,crmOnlyEdits:'unknown'}],
    },
    consumedRequestIds:new Set(),
  });
  expect(result).toMatchObject({kind:'review',rows:[{action:'review-change',rowId:'fixture-assembly-row'}]});
  expect(JSON.stringify([incoming,result])).not.toMatch(/PRIVATE_|price|notes/);
});
