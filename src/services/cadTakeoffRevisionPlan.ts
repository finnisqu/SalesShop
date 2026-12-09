import type { QuoteTakeoffSeam } from '../types/quote';
import { readCadTakeoffSeams } from './cadTakeoffSeams';
import { isValidTakeoffPiece } from './quoteTakeoffsLite';

// This is not a v2/v3 wire adapter. Those messages use positional IDs.
// Only a validated future adapter with durable CAD IDs may call this planner.
export type CadRevisionTop = Readonly<{
  layoutId: string;
  areaId: string;
  groupId?: string;
  pieceIds: readonly string[];
  lengthIn: number;
  widthIn: number;
  count: number;
  seams?: readonly QuoteTakeoffSeam[];
}>;

export type CadTakeoffRevision = Readonly<{
  drawingId: string;
  revision: number;
  unsupportedCount: number;
  tops: readonly CadRevisionTop[];
}>;

type Change = 'added' | 'removed' | 'changed' | 'unchanged';
type Entry = Readonly<{ key: string; change: Change; before?: CadRevisionTop; after?: CadRevisionTop }>;
type IndexedTop = Readonly<{ signature: string; top: CadRevisionTop }>;
type Reason = 'not-draft' | 'invalid-source' | 'unsupported-source' |
  'different-drawing' | 'older-revision' | 'conflicting-revision';
export type CadTakeoffRevisionPlan =
  | { kind: 'blocked'; reason: Reason }
  | { kind: 'same-revision' | 'review'; entries: readonly Entry[] };

const stableId = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(v) &&
  // The current protocol emits positional aliases. They are not stable keys.
  !/^(?:layout|area|group|piece)-[0-9]+$/.test(v);

function index(snapshot: CadTakeoffRevision): Map<string, IndexedTop> | null {
  if (!stableId(snapshot.drawingId) || !Number.isSafeInteger(snapshot.revision) ||
      snapshot.revision < 0 || !Number.isSafeInteger(snapshot.unsupportedCount) ||
      snapshot.unsupportedCount < 0 || snapshot.tops.length > 1000) return null;
  const values = new Map<string, IndexedTop>();
  const members = new Set<string>();
  const counts = new Map<string, number>();
  let memberTotal = 0;
  let seamTotal = 0;
  for (const top of snapshot.tops) {
    if (!stableId(top.layoutId) || !stableId(top.areaId) ||
        (top.groupId !== undefined && !stableId(top.groupId)) ||
        !isValidTakeoffPiece({ id: '', name: '', lengthIn: top.lengthIn, widthIn: top.widthIn, count: top.count }) ||
        (counts.has(top.layoutId) && counts.get(top.layoutId) !== top.count) ||
        !top.pieceIds.length || (memberTotal += top.pieceIds.length) > 1000) return null;
    counts.set(top.layoutId, top.count);
    const ids = [...top.pieceIds].sort();
    for (const id of ids) {
      if (!stableId(id)) return null;
      const member = JSON.stringify([top.layoutId, id]);
      if (members.has(member)) return null;
      members.add(member);
    }
    const key = JSON.stringify([top.layoutId, ids]);
    const seamList = top.seams?.length
      ? readCadTakeoffSeams(top.seams, top.lengthIn, top.widthIn) : [];
    if (!seamList || (seamTotal += seamList.length) > 1000) return null;
    const seams = seamList.map(s => JSON.stringify([s.kind, s.axis, s.offsetIn])).sort();
    values.set(key, { top, signature: JSON.stringify([
      top.areaId, top.groupId ?? null, top.lengthIn, top.widthIn, top.count, seams,
    ]) });
  }
  return values;
}

/** Classify a re-send for preview. Never creates, updates, prices or deletes a quote. */
export function planCadTakeoffRevision(
  previous: CadTakeoffRevision,
  incoming: CadTakeoffRevision,
  quoteState: 'draft' | 'not-draft',
): CadTakeoffRevisionPlan {
  if (quoteState !== 'draft') return { kind: 'blocked', reason: 'not-draft' };
  const old = index(previous);
  const next = index(incoming);
  if (!old || !next) return { kind: 'blocked', reason: 'invalid-source' };
  if (previous.unsupportedCount || incoming.unsupportedCount) {
    return { kind: 'blocked', reason: 'unsupported-source' };
  }
  if (previous.drawingId !== incoming.drawingId) {
    return { kind: 'blocked', reason: 'different-drawing' };
  }
  if (incoming.revision < previous.revision) return { kind: 'blocked', reason: 'older-revision' };
  const entries: Entry[] = [...new Set([...old.keys(), ...next.keys()])].sort().map(key => {
    const before = old.get(key);
    const after = next.get(key);
    return {
      key,
      change: !before ? 'added' : !after ? 'removed'
        : before.signature === after.signature ? 'unchanged' : 'changed',
      before: before?.top, after: after?.top,
    };
  });
  if (previous.revision === incoming.revision) {
    return entries.every(e => e.change === 'unchanged')
      ? { kind: 'same-revision', entries }
      : { kind: 'blocked', reason: 'conflicting-revision' };
  }
  return { kind: 'review', entries };
}
