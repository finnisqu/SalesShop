export type ActionGroup = 'project' | 'phase' | 'building';
export interface ProjectAction {
  id: string;
  group: ActionGroup;
  groupName: string;
  title: string;
  dueDate: string;
  notes: string;
  completed: boolean;
}
export const PROJECT_ACTION_LIMIT = 150;
export const PROJECT_ACTION_TITLE_LIMIT = 120;
export const PROJECT_ACTION_GROUP_LIMIT = 64;
export const PROJECT_ACTION_NOTES_LIMIT = 500;
export type ActionDraft = Omit<ProjectAction, 'id' | 'completed'>;
export const emptyProjectAction: ActionDraft = {
  group: 'project', groupName: '', title: '', dueDate: '', notes: '',
};

export function validActionDate(date: string) {
  if (!date) return true;
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = new Date(date + 'T00:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}

export function validateProjectActions(value: unknown): value is ProjectAction[] {
  if (!Array.isArray(value) || value.length > PROJECT_ACTION_LIMIT) return false;
  const ids = new Set<string>();
  return value.every((row: unknown) => {
    if (!row || typeof row !== 'object' || Array.isArray(row) || Object.keys(row).length !== 7) return false;
    const r = row as Partial<ProjectAction>;
    if (typeof r.id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(r.id) || ids.has(r.id) ||
        (r.group !== 'project' && r.group !== 'phase' && r.group !== 'building') ||
        typeof r.groupName !== 'string' || r.groupName.length > PROJECT_ACTION_GROUP_LIMIT ||
        (r.group === 'project' ? r.groupName !== '' : !r.groupName.trim()) ||
        typeof r.title !== 'string' || !r.title.trim() || r.title.length > PROJECT_ACTION_TITLE_LIMIT ||
        typeof r.dueDate !== 'string' || !validActionDate(r.dueDate) ||
        typeof r.notes !== 'string' || r.notes.length > PROJECT_ACTION_NOTES_LIMIT ||
        typeof r.completed !== 'boolean') return false;
    ids.add(r.id);
    return true;
  });
}

export function actionGroupName(action: Pick<ProjectAction, 'group' | 'groupName'>) {
  return action.group === 'project' ? 'General' : action.groupName;
}
export function projectActionGroupKey({group, groupName}: Pick<ProjectAction, 'group' | 'groupName'>) {
  return group + ':' + groupName.trim().toLowerCase();
}
export function nextProjectAction(actions: readonly ProjectAction[]) {
  // Earliest deadline first, undated actions in checklist order.
  return actions.reduce<ProjectAction | undefined>((next, row) => {
    if (row.completed) return next;
    return !next || (row.dueDate && (!next.dueDate || row.dueDate < next.dueDate)) ? row : next;
  }, undefined);
}
export function todayForProjectActions(now = new Date()) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')].join('-');
}
export function actionDeadline(row: ProjectAction, today: string) {
  return row.completed || !row.dueDate ? null :
    row.dueDate < today ? 'Overdue' : row.dueDate === today ? 'Due today' : null;
}

export function makeProjectAction(input: ActionDraft, id: string = crypto.randomUUID(),
  completed = false): ProjectAction {
  return {
    id, group: input.group, groupName: input.group === 'project' ? '' : input.groupName.trim(),
    title: input.title.trim(), dueDate: input.dueDate, notes: input.notes.trim(), completed,
  };
}
const templateTitles = {
  phase: ['Order material', 'Material delivery'],
  building: ['Install countertops', 'Invoice customer', 'Pay installer'],
} as const;

export function addProjectActionTemplate(actions: readonly ProjectAction[], group: 'phase' | 'building',
  groupName: string, newId: () => string = () => crypto.randomUUID()): ProjectAction[] {
  const name = groupName.trim();
  if (!name || name.length > PROJECT_ACTION_GROUP_LIMIT) throw new Error('Enter a group name.');
  const key = projectActionGroupKey({group, groupName:name});
  const existing = actions.filter(action => projectActionGroupKey(action) === key);
  const titles = new Set(existing.map(action => action.title.trim().toLowerCase()));
  const additions = templateTitles[group].filter(title => !titles.has(title.toLowerCase()))
    .map(title => makeProjectAction({...emptyProjectAction, title, group, groupName:existing[0]?.groupName ?? name}, newId()));
  if (actions.length + additions.length > PROJECT_ACTION_LIMIT) throw new Error('This checklist is full.');
  return [...actions, ...additions];
}
