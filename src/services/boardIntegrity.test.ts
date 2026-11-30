import { describe, expect, it } from 'vitest';
import type { Activity, Project } from '../types/crm';
import {
  applyProjectStageTransition,
  projectAttentionFlags,
  resolveProjectStageRequest,
} from './boardIntegrity';

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: 'project-1',
    name: 'Test Project',
    stage: 'Bid Sent',
    stageChangedAt: '2026-09-01T12:00:00.000Z',
    lastTouchpoint: '2026-09-01',
    createdAt: '2026-08-01T12:00:00.000Z',
    updatedAt: '2026-09-01T12:00:00.000Z',
    ...overrides,
  };
}

function signedActivity(): Activity {
  return {
    id: 'activity-signed',
    type: 'quote-signed',
    summary: 'Quote signed',
    projectId: 'project-1',
    quoteId: 'quote-1',
    occurredAt: '2026-09-15T12:00:00.000Z',
  };
}

describe('board stage integrity', () => {
  it('does not create a transition when dropping a card back into its current stage', () => {
    const original = project();
    const result = applyProjectStageTransition(original, 'Bid Sent', [], '2026-10-06T12:00:00.000Z');
    expect(result.changed).toBe(false);
    expect(result.project).toBe(original);
  });

  it('records a dedicated stageChangedAt timestamp on a real move', () => {
    const result = applyProjectStageTransition(project(), 'Negotiation', [], '2026-10-06T12:00:00.000Z');
    expect(result.changed).toBe(true);
    expect(result.project.stage).toBe('Negotiation');
    expect(result.project.stageChangedAt).toBe('2026-10-06T12:00:00.000Z');
    expect(result.project.updatedAt).toBe('2026-10-06T12:00:00.000Z');
  });

  it('protects signed-quote wins from being dragged back into an unwon stage', () => {
    const original = project({ stage: 'Closed Won' });
    const resolved = resolveProjectStageRequest(original, 'Discovery', [signedActivity()]);
    expect(resolved.stage).toBe('Closed Won');
    expect(resolved.blockedReason).toMatch(/signed quote/i);

    const lost = resolveProjectStageRequest(original, 'Closed Lost', [signedActivity()]);
    expect(lost.stage).toBe('Closed Won');
  });

  it('allows a signed project to advance to Completed', () => {
    const result = applyProjectStageTransition(
      project({ stage: 'Closed Won' }),
      'Completed',
      [signedActivity()],
      '2026-10-06T12:00:00.000Z',
    );
    expect(result.changed).toBe(true);
    expect(result.project.stage).toBe('Completed');
  });

  it('does not regress Completed projects', () => {
    const result = applyProjectStageTransition(
      project({ stage: 'Completed' }),
      'Negotiation',
      [],
      '2026-10-06T12:00:00.000Z',
    );
    expect(result.changed).toBe(false);
    expect(result.project.stage).toBe('Completed');
  });
});

describe('board attention logic', () => {
  it('surfaces deterministic stale and follow-up flags without changing project state', () => {
    const flags = projectAttentionFlags(
      project({ stage: 'Negotiation', lastTouchpoint: '2026-09-01', dueDate: '2026-10-05' }),
      new Date(2026,9,6,12),
    );
    expect(flags.map((flag) => flag.kind)).toEqual(expect.arrayContaining(['overdue', 'stale-touch', 'awaiting-response']));
  });

  it('treats a deadline as overdue from local midnight and today as due soon', () => {
    for (const hour of [0,8,12,23]) {
      const now=new Date(2026,10,1,hour,5); // fall DST boundary
      expect(projectAttentionFlags(project({dueDate:'2026-10-31'}),now))
        .toContainEqual({kind:'overdue',label:'Past due'});
      const today=projectAttentionFlags(project({dueDate:'2026-11-01'}),now);
      expect(today).toContainEqual({kind:'due-soon',label:'Due soon'});
      expect(today.some(flag=>flag.kind==='overdue')).toBe(false);
    }
  });

  it('uses date boundaries for two-day urgency and 7/21-day touchpoint flags', () => {
    const now=new Date(2026,2,8,1); // spring DST boundary
    const flags=projectAttentionFlags(project({dueDate:'2026-03-10',lastTouchpoint:'2026-02-15'}),now);
    expect(flags.map(flag=>flag.kind)).toEqual(['due-soon','stale-touch','awaiting-response']);
    expect(flags[1].label).toBe('21d since touch');
    expect(projectAttentionFlags(project({dueDate:'2026-03-11',lastTouchpoint:'2026-03-02'}),now)).toEqual([]);
    expect(projectAttentionFlags(project({lastTouchpoint:'2026-03-01'}),now).map(flag=>flag.kind))
      .toEqual(['awaiting-response']);
  });

  it('does not normalize impossible dates or flag closed Deals as overdue',()=>{
    const now=new Date(2026,2,8,10);
    expect(projectAttentionFlags(project({dueDate:'2026-02-31',lastTouchpoint:'2026-02-30'}),now)).toEqual([]);
    expect(projectAttentionFlags(project({stage:'Completed',dueDate:'2026-01-01'}),now)).toEqual([]);
  });

  it('flags won work with no next action', () => {
    const flags = projectAttentionFlags(
      project({ stage: 'Closed Won', lastTouchpoint: '2026-10-05', nextAction: undefined }),
      new Date(2026,9,6,12),
    );
    expect(flags.some((flag) => flag.kind === 'won-no-next-action')).toBe(true);
  });
});
