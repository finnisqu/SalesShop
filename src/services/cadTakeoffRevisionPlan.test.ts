import { describe, expect, it } from 'vitest';
import { planCadTakeoffRevision, type CadTakeoffRevision, type CadRevisionTop } from './cadTakeoffRevisionPlan';

const top: CadRevisionTop = {
  layoutId: 'layout-kitchen', areaId: 'area-island', pieceIds: ['stone-a', 'stone-b'],
  lengthIn: 81.997, widthIn: 25.5, count: 2,
  seams: [{ kind: 'cut', axis: 'length', offsetIn: 31.247 },
    { kind: 'planned', axis: 'length', offsetIn: 43.372 }],
};
const spare: CadRevisionTop = { ...top, pieceIds: ['stone-spare'], seams: [] };
const doc = (tops: readonly CadRevisionTop[] = [top], revision = 3): CadTakeoffRevision => ({
  drawingId: 'saved-drawing-204', revision, tops, unsupportedCount: 0,
});

describe('CAD revision comparison', () => {
  it('treats the same saved revision as a no-op, even if rows, members, or seams arrive in another order', () => {
    const shuffled = { ...top, pieceIds: [...top.pieceIds].reverse(), seams: [...top.seams!].reverse() };
    const result = planCadTakeoffRevision(doc([top, spare]), doc([spare, shuffled]), 'draft');
    expect(result).toMatchObject({ kind: 'same-revision', entries: [{ change: 'unchanged' }, { change: 'unchanged' }] });
  });

  it('distinguishes exact dimension changes, additions, removals, and retained rows', () => {
    const old = doc([top, spare, {...spare, pieceIds: ['stone-removed']}]);
    const next = doc([{...top, lengthIn: 81.998}, spare, {...spare, pieceIds: ['stone-new']}], 4);
    const before = JSON.stringify([old, next]);
    const result = planCadTakeoffRevision(old, next, 'draft');
    expect(result).toMatchObject({ kind: 'review', entries: [{change:'changed'}, {change:'added'}, {change:'removed'}, {change:'unchanged'}] });
    expect(JSON.stringify([old, next])).toBe(before);
  });

  it('flags changed area, group, repeat count or seam datum for review', () => {
    for (const changed of [
      {...top, areaId: 'area-perimeter'}, {...top, groupId: 'group-perimeter'},
      {...top, count: 3}, {...top, seams: [{kind:'cut', axis:'length', offsetIn:31.246}] as const},
    ]) {
      expect(planCadTakeoffRevision(doc(), doc([changed], 4), 'draft')).toMatchObject({
        kind: 'review', entries: [{change:'changed'}],
      });
    }
  });

  it('does not silently overwrite a changed copy of the same revision or an older revision', () => {
    expect(planCadTakeoffRevision(doc(), doc([{...top,count: 3}]), 'draft'))
      .toEqual({kind:'blocked',reason:'conflicting-revision'});
    expect(planCadTakeoffRevision(doc(), doc([top], 2), 'draft'))
      .toEqual({kind:'blocked',reason:'older-revision'});
  });

  it('shows a split or changed assembly membership as separate remove/add rows', () => {
    const result = planCadTakeoffRevision(doc(), doc([{...top,pieceIds:['stone-c']}],4), 'draft');
    expect(result).toMatchObject({kind:'review',entries:[{change:'removed'},{change:'added'}]});
  });

  it('does not match Save a Copy to the source even when the layout and piece IDs match', () => {
    expect(planCadTakeoffRevision(doc(), {...doc(),drawingId:'saved-drawing-copy'}, 'draft'))
      .toEqual({kind:'blocked',reason:'different-drawing'});
  });

  it('will not compare against an issued quote or treat unsupported geometry as a removal', () => {
    expect(planCadTakeoffRevision(doc(), doc(), 'not-draft'))
      .toEqual({kind:'blocked',reason:'not-draft'});
    expect(planCadTakeoffRevision(doc(), {...doc([],4),unsupportedCount:1}, 'draft'))
      .toEqual({kind:'blocked',reason:'unsupported-source'});
  });

  it('rejects reused assembly members, positional transport aliases, and invalid seams', () => {
    for (const invalid of [
      [top, {...spare, pieceIds:['stone-b']}],
      [top, {...spare, count:3}],
      [{...top, pieceIds:['piece-1']}],
      [{...top, seams: [{kind:'cut', axis:'length', offsetIn:200}] as const}],
    ]) {
      expect(planCadTakeoffRevision(doc(), doc(invalid,4), 'draft'))
        .toEqual({kind:'blocked',reason:'invalid-source'});
    }
  });
});
