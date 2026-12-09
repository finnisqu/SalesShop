import {describe,expect,it} from 'vitest';
import {reviewFixtureCadRevision} from './cad-revision-boundary';

const drawingId='cad-drawing:a1234567-1234-1234-1234-123456789012';
const requestId='ffeeddcc-1234-1234-1234-123456789012';
const top={
  layoutId:'cad-layout:kitchen',areaId:'cad-area:island',groupId:'cad-group:countertop',
  pieceIds:['cad-piece:native-a','cad-piece:native-b'],
  lengthIn:81.997,widthIn:25.5,count:2,
  seams:[{kind:'cut',axis:'length',offsetIn:31.247}] as const,
};
const prior={drawingId,revision:3,unsupportedCount:0,tops:[top]};
const next={...prior,revision:4,tops:[{...top,lengthIn:81.998}]};
const message={requestId,snapshot:next};
type Context=Parameters<typeof reviewFixtureCadRevision>[1];
const draft:NonNullable<Context['draft']>={
  id:'draft-123',ownerUserId:'owner-a',organizationId:'org-a',version:2,state:'draft',prior,
  linkedRows:[{rowId:'fixture-row-a',provenance:{kind:'verified',source:{
    drawingId,revision:3,layoutId:top.layoutId,pieceIds:top.pieceIds,
  }},current:top,crmOnlyEdits:'none'}],
};
const context:Context={
  source:'expected-direct-frame',actor:{kind:'verified-fixture',userId:'owner-a',organizationId:'org-a'},
  selection:{draftId:draft.id,draftVersion:draft.version,requestId},draft,consumedRequestIds:new Set<string>(),
};
const review=(data:unknown=message,ctx=context)=>reviewFixtureCadRevision(data,ctx);
const withTop=(row:unknown)=>({...message,snapshot:{...next,tops:[row]}});

describe('fixture CAD revision boundary, not a runtime handler',()=>{
  it('accepts the exact owner/scoped synthetic sample without returning private data or consuming replay state',()=>{
    const privateDraft={...draft,title:'PRIVATE_QUOTE',notes:'PRIVATE_NOTES',price:792.19};
    const before=JSON.stringify(privateDraft);
    const result=review(message,{...context,draft:privateDraft});
    expect(result).toMatchObject({kind:'review',sameRevision:false,rows:[{action:'review-change',rowId:'fixture-row-a'}]});
    expect(JSON.stringify(result)).not.toMatch(/PRIVATE_|792.19|price|notes/);
    expect(JSON.stringify(privateDraft)).toBe(before);
    expect(context.consumedRequestIds.size).toBe(0);
  });

  it('rejects missing, malformed, inherited, accessor, extra, and misplaced identity fields',()=>{
    let looked=false;
    const getter={...message,get snapshot(){looked=true;return next;}};
    const sparse=new Array(2);
    const symbol=Symbol('extra');
    for(const bad of [
      null, [], 'json is not the fixture envelope', {snapshot:next}, {requestId},
      {...message,requestId:'bad-id'}, {...message,draftId:'draft-123'}, {...message,userId:'owner-a'},
      {...message,[symbol]:1}, Object.create(message), getter,
      {...message,snapshot:{...next,revision:undefined}}, {...message,snapshot:{...next,unsupportedCount:-1}},
      {...message,snapshot:{...next,drawingId:'cad-drawing:unverified'}},
      {...message,snapshot:{...next,notes:'private'}},{...message,snapshot:{...next,tops:[]}},
      {...message,snapshot:{...next,tops:sparse}},{...message,snapshot:{...next,tops:Array(1001).fill(top)}},
      withTop({...top,areaId:'area-1'}),withTop({...top,groupId:undefined}),withTop({...top,price:5}),
      withTop({...top,lengthIn:Infinity}),withTop({...top,widthIn:'25.5'}),withTop({...top,count:1.25}),
      withTop({...top,pieceIds:[]}),withTop({...top,pieceIds:sparse}),
      withTop({...top,pieceIds:['piece-1']}),withTop({...top,seams:undefined}),
      withTop({...top,seams:[{...top.seams[0],offsetIn:800}]}),
      withTop({...top,seams:[{...top.seams[0],description:'private'}]}),
      withTop({...top,seams:[{kind:'cut',axis:'length'}]}),
    ]){
      expect(review(bad)).toEqual({kind:'blocked',reason:'invalid-message'});
    }
    // An accessor did not run and a benign malformed input did not throw.
    expect(looked).toBe(false);
    expect(reviewFixtureCadRevision(undefined,context)).toEqual({kind:'blocked',reason:'invalid-message'});
  });

  it('rejects unknown frame/actor, absent draft, different draft, different organization, and another quote owner before inspecting payload',()=>{
    for(const ctx of [
      {...context,source:'untrusted' as const},
      {...context,actor:{kind:'unknown' as const}},
      {...context,draft:null},
      {...context,selection:{...context.selection,draftId:'other-draft'}},
      {...context,actor:{kind:'verified-fixture' as const,userId:'owner-b',organizationId:'org-a'}},
      {...context,actor:{kind:'verified-fixture' as const,userId:'owner-a',organizationId:'org-b'}},
    ]){
      expect(review(message,ctx)).toEqual({kind:'blocked',reason:'unavailable'});
    }
    expect(review({unexpected:true},{...context,source:'untrusted'})).toEqual({kind:'blocked',reason:'unavailable'});
  });

  it('rejects issued drafts, unknown and replayed request IDs, and stale draft version',()=>{
    expect(review(message,{...context,draft:{...draft,state:'issued'}})).toEqual({kind:'blocked',reason:'not-draft'});
    expect(review(message,{...context,draft:{...draft,version:3}})).toEqual({kind:'blocked',reason:'stale-draft'});
    expect(review({...message,requestId:'eeeeeeee-1234-1234-1234-123456789012'})).toEqual({kind:'blocked',reason:'unknown-request'});
    const used=new Set([requestId]);
    expect(review(message,{...context,consumedRequestIds:used})).toEqual({kind:'blocked',reason:'replayed-request'});
    expect([...used]).toEqual([requestId]);
  });

  it('rejects stale, conflicting, cross-drawing and unsupported snapshots; a genuine same-revision resend stays a no-op',()=>{
    for(const [snapshot,reason] of [
      [{...next,revision:2},'older-revision'],
      [{...next,revision:3},'conflicting-revision'],
      [{...next,drawingId:'cad-drawing:ba234567-1234-1234-1234-123456789012'},'different-drawing'],
      [{...next,tops:[],unsupportedCount:1},'unsupported-source'],
      [{...next,tops:[top,{...top,pieceIds:['cad-piece:native-b']}]},'invalid-source'],
    ] as const){
      expect(review({...message,snapshot})).toEqual({kind:'blocked',reason});
    }
    expect(review({...message,snapshot:prior})).toMatchObject({kind:'review',sameRevision:true,rows:[{action:'unchanged'}]});
  });
});
