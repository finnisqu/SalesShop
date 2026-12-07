import { supabase } from '../lib/supabase';
import {forEachCloudWriteBatch} from './cloudWriteBatches';
import type {
  Activity,
  ActivityMetadata,
  ActivityType,
  Company,
  CompanyKind,
  Contact,
  CrmDocument,
  Project,
  ProjectStage,
} from '../types/crm';
import {normalizeDealPipeline} from '../types/crm';

const CRM_TABLES = ['activities', 'projects', 'contacts', 'companies'] as const;
type CrmTable = (typeof CRM_TABLES)[number];
type DbRow = Record<string, unknown>;

function valueOrUndefined(value: unknown) {
  return value === null || value === undefined || value === '' ? undefined : String(value);
}

function numericOrUndefined(value: unknown) {
  if (value === null || value === undefined || value === '') return undefined;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : undefined;
}

function atLeastAsNew(localValue: string, serverValue?: string) {
  if (!serverValue) return true;
  const localTime = Date.parse(localValue);
  const serverTime = Date.parse(serverValue);
  if (!Number.isFinite(localTime) || !Number.isFinite(serverTime)) return localValue >= serverValue;
  return localTime >= serverTime;
}

/** PostgREST commonly caps a response at 1,000 rows. Always page by a
 * stable secondary key; don't silently hide older interactions. */
const CRM_PAGE_SIZE=500;
async function selectRows(table: CrmTable, organizationId: string) {
  if (!supabase) return [] as DbRow[];
  const rows:DbRow[]=[];
  for(let start=0;;start+=CRM_PAGE_SIZE){
    const {data,error}=await supabase.from(table).select('*')
      .eq('organization_id',organizationId)
      .order('sort_order',{ascending:true}).order('id',{ascending:true})
      .range(start,start+CRM_PAGE_SIZE-1);
    if(error)throw error;
    const page=(data??[]) as DbRow[];
    rows.push(...page);
    if(page.length<CRM_PAGE_SIZE)return rows;
  }
}

export async function loadNormalizedCrm(organizationId: string): Promise<CrmDocument | null> {
  if (!supabase) return null;

  const [companyRows, contactRows, projectRows, activityRows] = await Promise.all([
    selectRows('companies', organizationId),
    selectRows('contacts', organizationId),
    selectRows('projects', organizationId),
    selectRows('activities', organizationId),
  ]);

  if (!companyRows.length && !contactRows.length && !projectRows.length && !activityRows.length) return null;

  const companies: Company[] = companyRows.map((row) => ({
    id: String(row.id),
    ownerUserId:valueOrUndefined(row.owner_user_id),
    name: String(row.name),
    email: valueOrUndefined(row.email),
    phone: valueOrUndefined(row.phone),
    kind: (row.kind === 'non-customer' ? 'non-customer' : 'customer') as CompanyKind,
    aliases: Array.isArray(row.aliases) ? row.aliases.map(String).filter(Boolean) : [],
    identityExclusions: Array.isArray(row.identity_exclusions) ? row.identity_exclusions.map(String).filter(Boolean) : [],
    annualUnits: numericOrUndefined(row.annual_units),
    averageUnitValue: numericOrUndefined(row.average_unit_value),
    expectedSharePct: numericOrUndefined(row.expected_share_pct),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));
  const companyNames = new Map(companies.map((company) => [company.id, company.name]));

  const contacts: Contact[] = contactRows.map((row) => ({
    id: String(row.id),
    ownerUserId:valueOrUndefined(row.owner_user_id),
    companyId: valueOrUndefined(row.company_id),
    name: String(row.name),
    email: valueOrUndefined(row.email),
    phone: valueOrUndefined(row.phone),
    title: valueOrUndefined(row.title),
    identityExclusions: Array.isArray(row.identity_exclusions) ? row.identity_exclusions.map(String).filter(Boolean) : [],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  }));

  const projects: Project[] = projectRows.map((row) => {
    const companyId = valueOrUndefined(row.company_id);
    return {
      id: String(row.id),
      name: String(row.name),
      companyId,
      companyName: companyId ? companyNames.get(companyId) : undefined,
      stage: String(row.stage) as ProjectStage,
      pipeline: normalizeDealPipeline(row.pipeline),
      stageChangedAt: valueOrUndefined(row.stage_changed_at),
      dueDate: valueOrUndefined(row.due_date),
      originalDueDate:valueOrUndefined(row.original_due_date),
      dueDateResponsibility:row.due_date_responsibility==='internal'
        ||row.due_date_responsibility==='external'||row.due_date_responsibility==='neutral'
        ?row.due_date_responsibility:undefined,
      dueDateChangeReason:valueOrUndefined(row.due_date_change_reason),
      dueDateHistory:Array.isArray(row.due_date_history)
        ?row.due_date_history.filter((entry):entry is import('../types/crm').DueDateRevision=>
          !!entry&&typeof entry==='object'&&typeof entry.at==='string') : [],
      assignedUserId: valueOrUndefined(row.assigned_user_id),
      amount: numericOrUndefined(row.amount),
      nextAction: valueOrUndefined(row.next_action),
      lastTouchpoint: valueOrUndefined(row.last_touchpoint),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  });

  const activities: Activity[] = activityRows.map((row) => ({
    id: String(row.id),
    type: String(row.type) as ActivityType,
    summary: String(row.summary),
    projectId: valueOrUndefined(row.project_id),
    companyId: valueOrUndefined(row.company_id),
    contactId: valueOrUndefined(row.contact_id),
    quoteId: valueOrUndefined(row.quote_id),
    occurredAt: String(row.occurred_at),
    metadata: row.metadata && typeof row.metadata === 'object'
      ? row.metadata as ActivityMetadata
      : undefined,
  }));

  return { schemaVersion: 3, companies, contacts, projects, activities };
}

async function upsertRows(table: CrmTable, rows: Record<string, unknown>[]) {
  const client=supabase;
  if (!client || !rows.length) return;
  await forEachCloudWriteBatch(rows,async batch=>{
    const {error}=await client.from(table).upsert(batch,{
      onConflict:'organization_id,id',
    });
    if(error)throw error;
  });
}

/** A server row is authoritative for assignment; routine document saves
 * cannot undo a separately confirmed team reassignment. */
export function assigneeForCrmSync(localAssignee?:string,
  server?:{assignedUserId?:string}):string|null{
  return server ? (server.assignedUserId??null) : (localAssignee??null);
}

interface ServerCrmGuards {
  companies: Map<string, {updatedAt:string;email?:string;phone?:string}>;
  contacts: Map<string, string>;
  projects: Map<string, { updatedAt: string; stage: ProjectStage; stageChangedAt?: string; amount?: number; lastTouchpoint?: string; assignedUserId?:string }>;
  activities: Map<string, ActivityMetadata | null>;
}
/** Historical Activities are immutable except for explicitly timestamped
 * corrections. Skipping an older client copy protects a recent cloud edit. */
export function activityNeedsUpload(local:Activity,remoteMetadata?:ActivityMetadata|null):boolean{
  if(remoteMetadata===undefined)return true; // New Activity, no cloud row yet
  const localEdit=local.metadata?.editedAt;
  const serverEdit=remoteMetadata?.editedAt;
  if(!localEdit)return false; // Historical row: never overwrite cloud from stale cache
  if(!serverEdit)return true;
  const localTime=Date.parse(localEdit),serverTime=Date.parse(serverEdit);
  if(!Number.isFinite(localTime)||!Number.isFinite(serverTime))return false;
  return localTime>serverTime;
}

/** Fetch every conflict guard with deterministic pagination. A truncated
 * guard set must never treat existing CRM rows as new during a bulk sync. */
async function selectGuardRows(table:CrmTable,organizationId:string,columns:string):Promise<DbRow[]>{
  if(!supabase)return [];
  const rows:DbRow[]=[];
  for(let start=0;;start+=CRM_PAGE_SIZE){
    const {data,error}=await supabase.from(table).select(columns)
      .eq('organization_id',organizationId)
      .order('id',{ascending:true})
      .range(start,start+CRM_PAGE_SIZE-1);
    if(error)throw error;
    const page=(data??[]) as unknown as DbRow[];
    rows.push(...page);
    if(page.length<CRM_PAGE_SIZE)return rows;
  }
}

async function serverCrmGuards(organizationId: string): Promise<ServerCrmGuards> {
  const guards: ServerCrmGuards = {
    companies: new Map(),
    contacts: new Map(),
    projects: new Map(),
    activities: new Map(),
  };
  if (!supabase) return guards;

  const [companies, contacts, projects] = await Promise.all([
    selectGuardRows('companies',organizationId,'id,updated_at,email,phone'),
    selectGuardRows('contacts',organizationId,'id,updated_at'),
    selectGuardRows('projects',organizationId,
      'id,updated_at,stage,stage_changed_at,amount,last_touchpoint,assigned_user_id'),
  ]);
  companies.forEach((row) => guards.companies.set(String(row.id), {
    updatedAt:String(row.updated_at),email:valueOrUndefined(row.email),phone:valueOrUndefined(row.phone),
  }));
  contacts.forEach((row) => guards.contacts.set(String(row.id), String(row.updated_at)));
  projects.forEach((row) => guards.projects.set(String(row.id), {
    updatedAt: String(row.updated_at),
    stage: String(row.stage) as ProjectStage,
    stageChangedAt: valueOrUndefined(row.stage_changed_at),
    amount: numericOrUndefined(row.amount),
    lastTouchpoint: valueOrUndefined(row.last_touchpoint),
    assignedUserId: valueOrUndefined(row.assigned_user_id),
  }));
  // Only fetch immutable IDs and last explicit correction metadata, in pages.
  for(let start=0;;start+=CRM_PAGE_SIZE){
    const {data,error}=await supabase.from('activities').select('id,metadata')
      .eq('organization_id',organizationId)
      .order('id',{ascending:true})
      .range(start,start+CRM_PAGE_SIZE-1);
    if(error)throw error;
    const page=data??[];
    page.forEach(row=>guards.activities.set(String(row.id),
      row.metadata&&typeof row.metadata==='object'?row.metadata as ActivityMetadata:null));
    if(page.length<CRM_PAGE_SIZE)break;
  }
  return guards;
}

export async function syncNormalizedCrm(organizationId: string, document: CrmDocument) {
  if (!supabase) return;
  if (document.schemaVersion !== 3) throw new Error('Unsupported CRM document schema.');

  const guards = await serverCrmGuards(organizationId);

  const companies = document.companies
    .filter((company) => atLeastAsNew(company.updatedAt, guards.companies.get(company.id)?.updatedAt))
    .map((company, sortOrder) => ({
      organization_id: organizationId,
      id: company.id,
      name: company.name,
      // Missing legacy fields must not erase details captured on another device.
      // An explicitly saved empty string, in contrast, clears the column.
      email: (company.email ?? guards.companies.get(company.id)?.email)?.trim() || null,
      phone: (company.phone ?? guards.companies.get(company.id)?.phone)?.trim() || null,
      kind: company.kind,
      aliases: company.aliases ?? [],
      identity_exclusions: company.identityExclusions ?? [],
      annual_units: company.annualUnits ?? null,
      average_unit_value: company.averageUnitValue ?? null,
      expected_share_pct: company.expectedSharePct ?? null,
      sort_order: sortOrder,
      created_at: company.createdAt,
      updated_at: company.updatedAt,
    }));

  const contacts = document.contacts
    .filter((contact) => atLeastAsNew(contact.updatedAt, guards.contacts.get(contact.id)))
    .map((contact, sortOrder) => ({
      organization_id: organizationId,
      id: contact.id,
      company_id: contact.companyId ?? null,
      name: contact.name,
      email: contact.email ?? null,
      phone: contact.phone ?? null,
      title: contact.title ?? null,
      identity_exclusions: contact.identityExclusions ?? [],
      sort_order: sortOrder,
      created_at: contact.createdAt,
      updated_at: contact.updatedAt,
    }));

  const projects = document.projects
    .filter((project) => atLeastAsNew(project.updatedAt, guards.projects.get(project.id)?.updatedAt))
    .map((project, sortOrder) => {
      const server = guards.projects.get(project.id);
      let stage = project.stage;
      let amount = project.amount;
      let stageChangedAt = project.stageChangedAt;
      let lastTouchpoint = project.lastTouchpoint;
      if (server?.stage === 'Completed' && project.stage !== 'Completed') {
        stage = 'Completed';
        amount = server.amount ?? amount;
        stageChangedAt = server.stageChangedAt ?? stageChangedAt;
        lastTouchpoint = server.lastTouchpoint ?? lastTouchpoint;
      } else if (server?.stage === 'Closed Won' && project.stage !== 'Closed Won' && project.stage !== 'Completed') {
        stage = 'Closed Won';
        amount = server.amount ?? amount;
        stageChangedAt = server.stageChangedAt ?? stageChangedAt;
        lastTouchpoint = server.lastTouchpoint ?? lastTouchpoint;
      }
      return {
        organization_id: organizationId,
        id: project.id,
        company_id: project.companyId ?? null,
        name: project.name,
        stage,
        pipeline: normalizeDealPipeline(project.pipeline) ?? null,
        stage_changed_at: stageChangedAt ?? project.updatedAt,
        due_date: project.dueDate ?? null,
        original_due_date:project.originalDueDate??null,
        due_date_responsibility:project.dueDateResponsibility??null,
        due_date_change_reason:project.dueDateChangeReason??null,
        due_date_history:project.dueDateHistory??[],
        // Assignment changes use a separately acknowledged server update.
        // Ordinary CRM sync must never restore stale assignment values.
        assigned_user_id: assigneeForCrmSync(project.assignedUserId,server),
        amount: amount ?? null,
        next_action: project.nextAction ?? null,
        last_touchpoint: lastTouchpoint ?? null,
        sort_order: sortOrder,
        created_at: project.createdAt,
        updated_at: project.updatedAt,
      };
    });

  const activities = document.activities
    .filter(activity=>activityNeedsUpload(activity,guards.activities.get(activity.id)))
    .map((activity, sortOrder) => ({
    organization_id: organizationId,
    id: activity.id,
    type: activity.type,
    summary: activity.summary,
    project_id: activity.projectId ?? null,
    company_id: activity.companyId ?? null,
    contact_id: activity.contactId ?? null,
    quote_id: activity.quoteId ?? null,
    occurred_at: activity.occurredAt,
    metadata: activity.metadata ?? null,
    sort_order: sortOrder,
  }));

  await upsertRows('companies', companies);
  await upsertRows('contacts', contacts);
  await upsertRows('projects', projects);
  await upsertRows('activities', activities);
}

export async function deleteNormalizedProject(organizationId: string, projectId: string) {
  if (!supabase) return;
  const { error } = await supabase
    .from('projects')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', projectId);
  if (error) throw error;
}

/** Remote-first deletion for standalone CRM records. Do not update the local
 * cache until the server confirms a row was removed. Existing RLS still applies. */
export async function deleteNormalizedCrmRecord(
 organizationId:string,table:'companies'|'contacts'|'activities'|'projects',recordId:string,
):Promise<void>{
 if(!supabase)return;
 const {data,error}=await supabase.from(table).delete()
  .eq('organization_id',organizationId).eq('id',recordId).select('id');
 if(error)throw error;
 if(!data?.length)throw new Error('The record could not be deleted in this workspace. Check your permissions or its linked records.');
}
