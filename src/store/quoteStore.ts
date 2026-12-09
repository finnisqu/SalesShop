import {isUnitBillingLine,withUnitBilling} from '../services/quoteUnitBilling';
import {writeQuoteSourcing,type QuoteSourcingEdit} from '../services/quoteSourcing';
import {sourcingStateLine} from '../services/quoteSourcingState';
import {projectCostMetadata,writeProjectCost,type ProjectCostInput} from '../services/quoteProjectCosts';
import {planAreaSellingRate,planQuoteSellingRates,type SellingRateMargins} from '../services/quoteLinkedSellingRate';
import {isPriceRoundingLine,reconcileQuotePriceRounding,withPriceRounding,type PriceRoundingIncrement} from '../services/quotePriceRounding';
import {patchAreaFabricationDefaults} from '../services/quoteTakeoffsLite';
import {applyReviewCostEdits,type ReviewCostEdit} from '../services/quoteReviewCostEditing';
import {planQuoteProductionBaseline,type ProductionBaselineRates} from '../services/quoteProductionBaseline';
import {applyQuoteAreaMaterials,type AreaMaterialEdit} from '../services/quoteBulkAreaMaterials';
import { create } from 'zustand';
import { localQuoteRepository } from '../data/quoteRepository';
import {chooseActiveQuoteId} from '../services/quoteActiveSelection';
import { supabase } from '../lib/supabase';
import {
  applyQuoteSent,
  applyQuoteStatusChange,
  recordQuoteCreated,
  recordQuoteLinked,
  recordRevisionCreated,
} from '../services/quoteCrmService';
import {
  canPermanentlyDeleteQuote,
  createQuoteRevisionSnapshot,
  quoteCanCreateRevision,
  quoteIsCommerciallyEditable,
  sanitizeQuotePatchForStatus,
} from '../services/quoteIntegrity';
import {
  deleteNormalizedQuote,
  deleteConfirmedNormalizedQuote,
  deleteNormalizedQuoteLine,
  deleteNormalizedQuoteSection,
  syncNormalizedQuotes,
} from '../services/normalizedQuoteSync';
import { validatePricingScheduleForSend } from '../services/pricingSchedule';
import { assertQuoteHasNoPricingBlockers } from '../services/quoteDraftAudit';
import {assertMatchingApprovedDraft} from '../services/quoteIssueGuard';
import {mergeConfirmedSentQuote} from '../services/quoteIssueFinalize';
import {duplicateQuoteArea,duplicateQuoteAreas,copyQuoteAreaFromSource,copyQuoteAreasFromSource} from '../services/quoteAreaDuplicate';
import {duplicateQuoteScopeRows} from '../services/quoteScopeRowDuplicate';
import {sectionFromQuoteAreaPreset,type QuoteAreaPresetId} from '../services/quoteAreaPresets';
import {instantiateSavedAreaLayout,type SavedAreaLayout} from '../services/quoteSavedAreaLayouts';
import {createQuoteSlabPool} from '../services/quoteSharedSlabs';
import {copySalesDocument} from '../services/quoteDocumentCopy';
import { deleteQuoteAreaToGeneral, deleteQuoteAreaWithContents, moveQuoteLineToArea, reorderQuoteLine, setQuoteAreaOrder, setQuoteGeneralLineOrder, setQuoteTableOrder, type QuoteTableOrder } from '../services/quoteStructure';
import { applyJobSelectionsToQuote,type JobSelectionsPatch } from '../services/quoteJobSelections';
import { relinkQuotesForCompany, relinkQuotesForContact } from '../services/crmIdentity';
import {
  isDraftQuoteNumber,
  type Quote,
  type QuoteCustomerColumns,
  type QuoteDocument,
  type QuoteLine,
  type QuoteLineKind,
  type QuotePatch,
  type QuoteSection,
  type QuoteTakeoffLayout,
  type QuoteLayoutOccurrence,
  type QuoteUnitBillingOptions,
  type QuoteStatus,
  type QuoteSlabPool,
} from '../types/quote';
import type { Company, Contact } from '../types/crm';
import { useAuthStore } from './authStore';
import {useRolePerspectiveStore} from './rolePerspectiveStore';
import {cadTakeoffEditScope,type CadLiteTakeoffGroup} from '../services/cadLiteTakeoffImport';
import {appendCadHierarchy,appendLayoutArea,changeLayoutOccurrences,changeLayoutQuantity} from '../services/quoteTakeoffHierarchy';
import {applyQuoteScopeRowBatch,type QuoteScopeRowRef,type QuoteScopeBulkOperation} from '../services/quoteScopeRowBatch';
import {isGeneralTakeoffSection} from '../services/quoteCustomerPresentation';
import { detachQuoteTakeoff, patchQuoteTakeoff, patchQuoteTakeoffSinks, patchQuoteTakeoffMaterial, sectionTakeoffSf, ensureSmartTakeoffLine, upsertProjectMaterial, splitTakeoffPieces, syncManagedSinkLineEdit, unpriceDeletedTakeoffSink, setQuoteTakeoffSinkCharge, validTakeoffRowQuantity } from '../services/quoteTakeoffsLite';
import type { QuoteTakeoffPiece, QuoteTakeoffSink, QuoteLineMaterialReference, QuoteLineRateReference } from '../types/quote';

interface QuoteState {
  quotes: Quote[];
  activeQuoteId: string | null;
  recentCatalogInsert: { quoteId: string; lineId: string } | null;
  clearCatalogInsert: () => void;
  hydrated: boolean;
  undoStacks: Record<string, Quote[]>;
  redoStacks: Record<string, Quote[]>;
  hydrate: () => void;
  createQuote: (prefill?: Partial<Pick<Quote, 'documentType' | 'title' | 'projectId' | 'companyId' | 'companyName' | 'contactId' | 'contactName' | 'contactEmail'>>) => string;
  /** Atomic Catalog draft creation: no phantom placeholder line or empty draft. */
  createCadTakeoffQuote: (title:string,groups:CadLiteTakeoffGroup[])=>string|null;
  createCatalogQuote: (title:string,kind:'material'|'sink'|'rate'|'item',patch:Partial<Omit<QuoteLine,'id'>>)=>string;
  createChangeOrder: (sourceQuoteId: string) => string | null;
  duplicateDocument: (sourceQuoteId: string, requestedTitle: string) => string | null;
  selectQuote: (quoteId: string) => void;
  setQuoteAssignmentFromCloud: (quoteId: string, patch: Pick<Quote, 'ownerUserId' | 'divisionId' | 'teamId'>) => void;
  updateQuote: (quoteId: string, patch: QuotePatch) => void;
  saveUnitBilling:(quoteId:string,options:QuoteUnitBillingOptions|undefined,expected:Quote)=>boolean;
  setPriceRounding:(quoteId:string,sectionId:string|undefined,increment:PriceRoundingIncrement|undefined)=>void;
  archiveQuote: (quoteId: string) => void;
  deleteQuote: (quoteId: string) => void;
  /** Remote-confirmed removal for the Settings record-management dialog. */
  deleteQuoteFromManagement: (quoteId:string)=>Promise<void>;
  discardPurgedQuote:(quoteId:string)=>void;
  restoreQuote: (quoteId: string) => void;
  touchQuote: (quoteId: string) => void;
  relinkCompanyIdentity: (primary: Pick<Company, 'id' | 'name'>, duplicateId: string) => void;
  relinkContactIdentity: (primary: Pick<Contact, 'id' | 'name' | 'email'>, duplicateId: string) => void;
  linkQuoteCompany: (quoteId: string, company: Pick<Company, 'id' | 'name'>) => void;
  linkQuoteContact: (quoteId: string, contact: Pick<Contact, 'id' | 'name' | 'email'>) => void;
  addLine: (quoteId: string, kind?: QuoteLineKind, sectionId?: string) => string;
  addCatalogLine: (quoteId: string, kind: 'material' | 'sink' | 'rate' | 'item', patch: Partial<Omit<QuoteLine, 'id'>>) => string;
  updateLine: (quoteId: string, lineId: string, patch: Partial<Omit<QuoteLine, 'id'>>) => void;
  deleteLine: (quoteId: string, lineId: string) => void;
  reorderLine: (quoteId: string, lineId: string, direction: -1 | 1) => void;
  setGeneralLineOrder: (quoteId: string, lineIds: string[]) => void;
  moveLine: (quoteId: string, lineId: string, sectionId?: string) => void;
  /** One undo step for multi-row exclude, restore or move, across work tables. */
  bulkScopeRows:(quoteId:string,rows:QuoteScopeRowRef[],operation:QuoteScopeBulkOperation,targetSectionId?:string)=>number;
  duplicateScopeRows:(quoteId:string,rows:QuoteScopeRowRef[])=>number;
  addSection: (quoteId: string) => string;
  addAreaFromPreset: (quoteId:string,presetId:QuoteAreaPresetId)=>string;
  addAreaFromSavedLayout: (quoteId:string,layout:SavedAreaLayout)=>string;
  duplicateArea: (quoteId: string, sourceAreaId: string) => string;
  duplicateAreas:(quoteId:string,sourceAreaIds:string[])=>number;
  copyAreaFromQuote:(targetQuoteId:string,sourceQuoteId:string,sourceAreaId:string,includeSellingPrices?:boolean)=>string;
  copyAreasFromQuote:(targetQuoteId:string,sourceQuoteId:string,sourceAreaIds:string[],includeSellingPrices?:boolean)=>number;
  updateSection: (quoteId: string, sectionId: string, patch: Partial<Omit<QuoteSection, 'id'>>) => void;
  /** Atomic, undoable update to Area display or pre-existing live-SF selling rates. */
  bulkDeleteAreas:(quoteId:string,sectionIds:string[])=>number;
  commitQuoteTableOrder:(quoteId:string,order:QuoteTableOrder)=>void;
  bulkEditAreas:(quoteId:string,sectionIds:string[],patch:{
    customerDisplayMode?:'detail'|'summary';customerVisible?:boolean;sfRate?:number;
  })=>number;
  bulkEditAreaMaterials:(quoteId:string,sectionIds:string[],edit:AreaMaterialEdit)=>number;
  undoBulkAreaMaterials:(quoteId:string,after:Quote,undoEntry:Quote)=>boolean;
  saveProductionBaseline:(quoteId:string,rates:ProductionBaselineRates,expected:Quote)=>number;
  applyQuoteSellingRates:(quoteId:string,areaIds:readonly string[],settings:SellingRateMargins,expected:Quote)=>boolean;
  applyAreaSellingRate:(quoteId:string,areaId:string,margin:number,expected:Quote)=>boolean;
  saveQuoteSourcing:(quoteId:string,edit:QuoteSourcingEdit,expected:Quote)=>boolean;
  saveProjectCost:(quoteId:string,lineId:string|undefined,input:ProjectCostInput|null,expected:Quote)=>boolean;
  saveReviewCostEdits:(quoteId:string,areaId:string|null,edits:ReviewCostEdit[],expected:Quote)=>boolean;
  undoPricingReviewCosts:(quoteId:string,after:Quote,undoEntry:Quote)=>boolean;
  /** Explicit quote-wide pooled physical slab buying. No customer price edits. */
  addSlabPool:(quoteId:string,sectionIds:string[],spec:Omit<QuoteSlabPool,'sectionIds'|'materialKey'>)=>boolean;
  removeSlabPool:(quoteId:string,poolId:string)=>void;
  setAllCustomerDisplayModes: (quoteId: string, mode: 'detail' | 'summary') => void;
  importCadTakeoffAreas:(quoteId:string,groups:readonly CadLiteTakeoffGroup[],acknowledgeMatches:boolean)=>number;
  addTakeoffLayoutArea:(quoteId:string,layout:QuoteTakeoffLayout,areaName:string)=>boolean;
  changeTakeoffLayoutOccurrences:(quoteId:string,layoutId:string,rows:readonly QuoteLayoutOccurrence[],variant:string,expected:Quote)=>string|undefined;
  changeTakeoffLayoutQuantity:(quoteId:string,layoutId:string,quantity:number)=>string|undefined;
  updateTakeoffPieces: (quoteId: string, sectionId: string, pieces: QuoteTakeoffPiece[]) => void;
  setAreaFabricationDefaults:(quoteId:string,sectionId:string,defaults:{splashHeightIn:number;edgeProfile:string},pieceIds?:string[])=>void;
  updateTakeoffSinks: (quoteId: string, sectionId: string, sinks: QuoteTakeoffSink[]) => void;
  setTakeoffSinkCharge: (quoteId:string,sectionId:string,sinkId:string,include:boolean)=>void;
  selectTakeoffMaterial: (quoteId: string, sectionId: string, label: string, reference?: QuoteLineMaterialReference) => void;
  addTakeoffLine: (quoteId: string, sectionId: string) => string;
  setTakeoffRate: (quoteId: string, sectionId: string, value: number | undefined, reference?: QuoteLineRateReference) => void;
  pinProjectMaterial: (quoteId: string, label: string, reference?: QuoteLineMaterialReference) => void;
  applyJobSelections: (quoteId: string, options: JobSelectionsPatch) => void;
  unpinProjectMaterial: (quoteId: string, materialId: string) => void;
  ensureGeneralTakeoff: (quoteId: string) => string;
  splitTakeoff: (quoteId: string, sectionId: string, pieceIds: string[], title: string) => string;
  detachTakeoff: (quoteId: string, sectionId: string) => void;
  reorderSection: (quoteId: string, sectionId: string, targetSectionId: string) => void;
  setSectionOrder: (quoteId: string, orderedIds: string[]) => void;
  deleteSection: (quoteId: string, sectionId: string, disposition?: 'transfer' | 'delete') => void;
  setCustomerColumns: (quoteId: string, patch: Partial<QuoteCustomerColumns>) => void;
  recordSent: (quoteId: string, expectedDraftKey?:string) => Promise<void>;
  createRevision: (quoteId: string) => void;
  undoQuote: (quoteId: string) => void;
  redoQuote: (quoteId: string) => void;
}

const uid = (prefix: string) => `${prefix}_${crypto.randomUUID()}`;
const now = () => new Date().toISOString();

function localDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function canEditTakeoffHierarchy(quote:Quote){
 const auth=useAuthStore.getState();
 return !!cadTakeoffEditScope({mode:auth.mode,ready:auth.ready,userId:auth.user?.id,
  organizationId:auth.organizationId,ownerUserId:quote.ownerUserId,teamRole:auth.teamRole,
  teamDepartment:auth.teamDepartment,rolePreview:!!useRolePerspectiveStore.getState().activePerspective});
}

function cloudOrganizationId() {
  const auth = useAuthStore.getState();
  return supabase && auth.mode === 'cloud' ? auth.organizationId : null;
}

function reportCloudDeleteError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Cloud delete failed.';
  useAuthStore.setState({ error: `Cloud sync: ${message}` });
}

function newLine(kind: QuoteLineKind = 'item', sectionId?: string): QuoteLine {
  const textKind = kind === 'note' || kind === 'scope' || kind === 'warranty';
  const labels: Record<QuoteLineKind, string> = {
    item: 'New line item',
    material: 'Select material',
    sink: 'Select sink',
    rate: 'Select rate',
    allowance: 'Allowance',
    discount: 'Discount',
    tax: 'Taxes',
    note: 'Customer note',
    scope: 'Scope',
    warranty: 'Warranty',
  };
  const materialKind = kind === 'material';
  const sinkKind = kind === 'sink';
  const rateKind = kind === 'rate';
  return {
    id: uid('line'),
    sectionId,
    kind,
    description: labels[kind],
    pricingMode: textKind ? 'none' : materialKind || sinkKind || rateKind ? 'quantity-rate' : 'direct',
    quantity: sinkKind ? 1 : undefined,
    rate: undefined,
    amount: textKind || materialKind || sinkKind || rateKind ? undefined : 0,
    customerVisible: true,
    includeInTotal: !textKind,
  };
}

function newQuote(prefill: Partial<Pick<Quote, 'documentType' | 'title' | 'projectId' | 'companyId' | 'companyName' | 'contactId' | 'contactName' | 'contactEmail'>> = {}): Quote {
  const timestamp = now();
  const date = localDateKey();
  const id = uid('quote');
  return {
    id,
    quoteNumber: `DRAFT-${id}`,
    documentType: prefill.documentType ?? 'quote',
    originalQuoteDate: date,
    quoteDate: date,
    revision: 0,
    status: 'Draft',
    title: prefill.title?.trim() || 'Untitled quote',
    ownerUserId: useAuthStore.getState().mode === 'cloud' ? useAuthStore.getState().user?.id : undefined,
    projectId: prefill.projectId,
    companyId: prefill.companyId,
    companyName: prefill.companyName,
    contactId: prefill.contactId,
    contactName: prefill.contactName,
    contactEmail: prefill.contactEmail,
    sections: [],
    lines: [newLine('item')],
    customerColumns: { quantity: false, rate: false, lineAmount: true },
    customerNotes: '',
    internalNotes: '',
    history: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

function seedDocument(): QuoteDocument {
  const quote = newQuote({ title: 'Blue Jay Park', companyName: 'BAR Construction' });
  quote.lines = [
    { ...newLine('item'), description: 'Quartz countertops', amount: 14500 },
    { ...newLine('scope'), description: 'Includes standard fabrication and installation.' },
  ];
  quote.customerNotes = 'Final material selection and field measurements to be confirmed before production.';
  return { schemaVersion: 2, quotes: [quote], activeQuoteId: quote.id };
}

function persist(quotes: Quote[], activeQuoteId: string | null) {
  localQuoteRepository.save({ schemaVersion: 2, quotes:reconcileQuotePriceRounding(quotes), activeQuoteId });
}

const QUOTE_HISTORY_LIMIT = 50;

function historyPatch(state: Pick<QuoteState, 'undoStacks' | 'redoStacks'>, quoteId: string, current: Quote) {
  return {
    undoStacks: {
      ...state.undoStacks,
      [quoteId]: [...(state.undoStacks[quoteId] ?? []), structuredClone(current)].slice(-QUOTE_HISTORY_LIMIT),
    },
    redoStacks: {
      ...state.redoStacks,
      [quoteId]: [],
    },
  };
}

async function reconcileQuoteSnapshotInCloud(current: Quote, target: Quote, document: QuoteDocument) {
  const organizationId = cloudOrganizationId();
  if (!organizationId) return;
  const targetLineIds = new Set(target.lines.map((line) => line.id));
  const targetSectionIds = new Set(target.sections.map((section) => section.id));
  await Promise.all([
    ...current.lines.filter((line) => !targetLineIds.has(line.id))
      .map((line) => deleteNormalizedQuoteLine(organizationId, line.id)),
    ...current.sections.filter((section) => !targetSectionIds.has(section.id))
      .map((section) => deleteNormalizedQuoteSection(organizationId, section.id)),
  ]);
  await syncNormalizedQuotes(organizationId, document);
}

function localBaseNumber(quotes: Quote[], date: string) {
  const prefix = `Q-${date.replaceAll('-', '')}-`;
  const max = quotes.reduce((highest, quote) => {
    if (quote.documentType === 'change-order' || !quote.quoteNumber.startsWith(prefix)) return highest;
    const match = quote.quoteNumber.match(/^Q-\d{8}-(\d+)$/);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

function localCommercialIdentity(quote: Quote, quotes: Quote[]) {
  if (!isDraftQuoteNumber(quote.quoteNumber)) {
    return { quoteNumber: quote.quoteNumber, changeOrderNumber: quote.changeOrderNumber };
  }

  if (quote.documentType === 'change-order') {
    const parent = quote.parentQuoteId ? quotes.find((candidate) => candidate.id === quote.parentQuoteId) : undefined;
    if (!parent || isDraftQuoteNumber(parent.quoteNumber)) {
      throw new Error('The original agreement must be sent before its Change Order can be sent.');
    }
    const next = quotes.reduce((highest, candidate) => candidate.parentQuoteId === parent.id
      ? Math.max(highest, candidate.changeOrderNumber ?? 0)
      : highest, 0) + 1;
    return { quoteNumber: `${parent.quoteNumber}-CO${String(next).padStart(2, '0')}`, changeOrderNumber: next };
  }

  return { quoteNumber: localBaseNumber(quotes, localDateKey()), changeOrderNumber: undefined };
}

async function assignCommercialIdentity(quote: Quote, document: QuoteDocument) {
  if (!isDraftQuoteNumber(quote.quoteNumber)) {
    return { quoteNumber: quote.quoteNumber, changeOrderNumber: quote.changeOrderNumber };
  }

  const auth = useAuthStore.getState();
  if (!supabase || auth.mode !== 'cloud' || !auth.organizationId) {
    return localCommercialIdentity(quote, document.quotes);
  }

  // Ensure this draft and its parent relationship exist before the atomic allocator runs.
  await syncNormalizedQuotes(auth.organizationId, document);
  const { data, error } = await supabase.rpc('assign_commercial_document_number', {
    p_organization_id: auth.organizationId,
    p_quote_id: quote.id,
  });
  if (error) throw error;
  const result = data as { quote_number?: unknown; change_order_number?: unknown } | null;
  const quoteNumber = result?.quote_number ? String(result.quote_number) : '';
  if (!quoteNumber) throw new Error('SalesShop could not assign an official document number.');
  const changeOrderNumber = result?.change_order_number === null || result?.change_order_number === undefined
    ? undefined
    : Number(result.change_order_number);
  return { quoteNumber, changeOrderNumber };
}

export const useQuoteStore = create<QuoteState>((rawSet, get) => {
  const set=(patch:Partial<QuoteState>)=>rawSet(patch.quotes?{...patch,quotes:reconcileQuotePriceRounding(patch.quotes)}:patch);
  return {
  quotes: [],
  activeQuoteId: null,
  recentCatalogInsert: null,
  clearCatalogInsert: () => set({ recentCatalogInsert: null }),
  hydrated: false,
  undoStacks: {},
  redoStacks: {},

  hydrate: () => {
    if (get().hydrated) return;
    const stored = localQuoteRepository.load();
    if (!stored) {
      const seeded = seedDocument();
      persist(seeded.quotes, seeded.activeQuoteId);
      set({ quotes: seeded.quotes, activeQuoteId: seeded.activeQuoteId, hydrated: true });
      return;
    }
    // A valid empty cloud workspace must stay empty: never generate a local
    // placeholder that could later upload as an unintended customer quote.
    const activeQuoteId=chooseActiveQuoteId(stored.quotes,stored.activeQuoteId);
    persist(stored.quotes, activeQuoteId);
    set({ quotes: stored.quotes, activeQuoteId, hydrated: true });
  },

  createQuote: (prefill = {}) => {
    const quote = newQuote(prefill);
    const quotes = [quote, ...get().quotes];
    persist(quotes, quote.id);
    set({ quotes, activeQuoteId: quote.id });
    recordQuoteCreated(quote);
    if (quote.projectId) recordQuoteLinked(quote);
    return quote.id;
  },

  createCadTakeoffQuote:(title,groups)=>{
    const quote=newQuote({documentType:'quote',title});
    if(!get().hydrated||!canEditTakeoffHierarchy(quote))return null;
    const result=appendCadHierarchy({...quote,lines:[]},groups,false);
    if(!result)return null;
    const updated={...result.quote,updatedAt:now()};
    const quotes=[updated,...get().quotes];
    persist(quotes,quote.id);
    set({quotes,activeQuoteId:quote.id});
    recordQuoteCreated(updated);
    return quote.id;
  },

  createCatalogQuote:(title,kind,patch)=>{
    const quote=newQuote({documentType:'quote',title:title.trim()||'Untitled quote'});
    const line:QuoteLine={...newLine(kind),...patch,kind};
    quote.lines=[line]; // A selected Catalog item is the only starter line.
    const quotes=[quote,...get().quotes];
    persist(quotes,quote.id);
    set({quotes,activeQuoteId:quote.id,
      recentCatalogInsert:{quoteId:quote.id,lineId:line.id}});
    recordQuoteCreated(quote);
    return quote.id;
  },

  /** A new independent draft. Keep scopes/prices, not sent identity, revisions or signature history. */
  duplicateDocument: (sourceQuoteId, requestedTitle) => {
    if(!requestedTitle.trim())return null;
    const source=get().quotes.find(q=>q.id===sourceQuoteId);
    if(!source||source.archivedAt)return null;
    const shell=newQuote({
      documentType:source.documentType==='pricing-schedule'?'pricing-schedule':'quote',
      title:requestedTitle.trim().slice(0,300),
      companyId:source.companyId,companyName:source.companyName,
      contactId:source.contactId,contactName:source.contactName,
      contactEmail:source.contactEmail,projectId:source.projectId,
    });
    const copy=copySalesDocument(source,shell);
    const quotes=[copy,...get().quotes];
    persist(quotes,copy.id);
    set({quotes,activeQuoteId:copy.id});
    recordQuoteCreated(copy);
    if(copy.projectId)recordQuoteLinked(copy);
    return copy.id;
  },
  createChangeOrder: (sourceQuoteId) => {
    const source = get().quotes.find((quote) => quote.id === sourceQuoteId);
    if (!source) return null;
    const parentId = source.documentType === 'change-order' ? source.parentQuoteId : source.id;
    const parent = parentId ? get().quotes.find((quote) => quote.id === parentId) : undefined;
    if (!parent || parent.status !== 'Signed') return null;

    const changeOrder = newQuote({
      documentType: 'change-order',
      title: `${parent.title} · Change Order`,
      projectId: parent.projectId,
      companyId: parent.companyId,
      companyName: parent.companyName,
      contactId: parent.contactId,
      contactName: parent.contactName,
      contactEmail: parent.contactEmail,
    });
    changeOrder.parentQuoteId = parent.id;
    changeOrder.address = parent.address;
    changeOrder.lines = [{ ...newLine('item'), description: 'Change order scope' }];

    const quotes = [changeOrder, ...get().quotes];
    persist(quotes, changeOrder.id);
    set({ quotes, activeQuoteId: changeOrder.id });
    recordQuoteCreated(changeOrder);
    return changeOrder.id;
  },

  setQuoteAssignmentFromCloud: (quoteId, patch) => {
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? { ...quote, ...patch } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  selectQuote: (activeQuoteId) => {
    persist(get().quotes, activeQuoteId);
    set({ activeQuoteId });
  },

  saveUnitBilling:(quoteId,options,expected)=>{
    const state=get(),current=state.quotes.find(q=>q.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return false;
    const updated=withUnitBilling(current,options,uid('line'));
    if(!updated||updated===current)return false;
    const history=historyPatch(state,quoteId,current),timestamp=now();
    const quotes=state.quotes.map(quote=>quote===current?{...updated,updatedAt:timestamp}:quote);
    persist(quotes,state.activeQuoteId);
    set({quotes,...history});
    const organizationId=cloudOrganizationId();
    if(!options&&organizationId){
      for(const line of current.lines.filter(isUnitBillingLine))
        void deleteNormalizedQuoteLine(organizationId,line.id).catch(reportCloudDeleteError);
    }
    return true;
  },

  setPriceRounding:(quoteId,sectionId,increment)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||(increment!==undefined&&current.lines.some(isUnitBillingLine)))return;
    const updated=withPriceRounding(current,sectionId,increment,uid('line'));
    if(updated===current)return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    const organizationId=cloudOrganizationId();
    const kept=new Set(updated.lines.map(l=>l.id));
    if(organizationId)for(const line of current.lines)if(isPriceRoundingLine(line)&&!kept.has(line.id))
      void deleteNormalizedQuoteLine(organizationId,line.id).catch(reportCloudDeleteError);
  },

  updateQuote: (quoteId, patch) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current) return;

    if (patch.status === 'Sent' && current.status !== 'Sent') {
      void get().recordSent(quoteId);
      return;
    }

    const safePatch = sanitizeQuotePatchForStatus(current, patch);
    if (safePatch.documentType && ((current.status !== 'Draft' && current.status !== 'Ready') || current.documentType === 'change-order')) {
      safePatch.documentType = current.documentType;
    }

    const timestamp = now();
    let updated: Quote = {
      ...current,
      ...safePatch,
      title: safePatch.title !== undefined ? safePatch.title : current.title,
      updatedAt: timestamp,
    };

    if (safePatch.status && safePatch.status !== current.status) {
      if (safePatch.status === 'Viewed') updated = { ...updated, viewedAt: timestamp };
      if (safePatch.status === 'Signed') updated = { ...updated, signedAt: timestamp };
      const identity = applyQuoteStatusChange(updated, current.status);
      updated = { ...updated, ...identity };
    }

    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? updated : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });

    if (Object.prototype.hasOwnProperty.call(safePatch, 'projectId') && safePatch.projectId && safePatch.projectId !== current.projectId) {
      recordQuoteLinked(updated);
    }
  },

  archiveQuote: (quoteId) => {
    const current=get().quotes.find(quote=>quote.id===quoteId);
    if(!current||current.archivedAt)return;
    const timestamp=now();
    const quotes=get().quotes.map(quote=>quote.id===quoteId
      ?{...quote,archivedAt:timestamp,updatedAt:timestamp}:quote);
    const nextActive=get().activeQuoteId===quoteId
      ?(quotes.find(quote=>quote.id!==quoteId&&!quote.archivedAt)?.id??quoteId)
      :get().activeQuoteId;
    persist(quotes,nextActive);
    set({quotes,activeQuoteId:nextActive});
  },

  deleteQuote: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current) return;

    if (!canPermanentlyDeleteQuote(current, get().quotes)) {
      const timestamp = now();
      const quotes = get().quotes.map((quote) => quote.id === quoteId
        ? { ...quote, archivedAt: timestamp, updatedAt: timestamp }
        : quote);
      const visible = quotes.find((quote) => !quote.archivedAt && quote.id !== quoteId);
      const activeQuoteId = get().activeQuoteId === quoteId ? (visible?.id ?? quoteId) : get().activeQuoteId;
      persist(quotes, activeQuoteId);
      set({ quotes, activeQuoteId });
      return;
    }

    const organizationId = cloudOrganizationId();
    const quotes = get().quotes.filter((quote) => quote.id !== quoteId);
    // A genuinely empty quote library is valid. Never replace the last deleted
    // test draft with a fresh fake "Untitled Quote".
    const activeQuoteId = chooseActiveQuoteId(quotes,
      get().activeQuoteId === quoteId ? null : get().activeQuoteId);
    persist(quotes, activeQuoteId);
    set({ quotes, activeQuoteId });
    if (organizationId) void deleteNormalizedQuote(organizationId, quoteId).catch(reportCloudDeleteError);
  },

  deleteQuoteFromManagement:async(quoteId)=>{
    const quote=get().quotes.find(item=>item.id===quoteId);
    if(!quote)throw new Error('This quote is no longer available.');
    if(!canPermanentlyDeleteQuote(quote,get().quotes))
      throw new Error('Only untouched drafts can be deleted normally.');
    const auth=useAuthStore.getState();
    if(auth.mode==='cloud'){
      const organizationId=cloudOrganizationId();
      if(!organizationId)throw new Error('Cloud workspace unavailable. No quote was deleted.');
      if(quote.ownerUserId!==auth.user?.id&&
        !(quote.ownerUserId==null&&
         (auth.teamRole==='owner'||auth.teamRole==='admin')))
        throw new Error('Only your own or unassigned legacy quotes can be deleted here.');
      await deleteConfirmedNormalizedQuote(organizationId,quoteId);
    }
    const next=get().quotes.filter(item=>item.id!==quoteId);
    const activeQuoteId=chooseActiveQuoteId(next,
      get().activeQuoteId===quoteId?null:get().activeQuoteId);
    persist(next,activeQuoteId);
    set({quotes:next,activeQuoteId});
  },

  discardPurgedQuote:(quoteId)=>{
    const quotes=get().quotes.filter(item=>item.id!==quoteId);
    const activeQuoteId=chooseActiveQuoteId(quotes,
      get().activeQuoteId===quoteId?null:get().activeQuoteId);
    // The local editing history must not retain purged test contracts.
    const {undoStacks,redoStacks}=get();
    const nextUndo={...undoStacks},nextRedo={...redoStacks};
    delete nextUndo[quoteId];
    delete nextRedo[quoteId];
    persist(quotes,activeQuoteId);
    set({quotes,activeQuoteId,undoStacks:nextUndo,redoStacks:nextRedo});
  },

  restoreQuote: (quoteId) => {
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, archivedAt: undefined, updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  touchQuote: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current) return;
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? { ...quote, updatedAt: timestamp } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  relinkCompanyIdentity: (primary, duplicateId) => {
    const timestamp = now();
    const quotes = relinkQuotesForCompany(get().quotes, { ...primary, kind: 'customer', createdAt: timestamp, updatedAt: timestamp }, duplicateId, timestamp);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  relinkContactIdentity: (primary, duplicateId) => {
    const timestamp = now();
    const quotes = relinkQuotesForContact(get().quotes, { ...primary, createdAt: timestamp, updatedAt: timestamp }, duplicateId, timestamp);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  linkQuoteCompany: (quoteId, company) => {
    const timestamp = now();
    const quotes = get().quotes.map((quote) => {
      if (quote.id !== quoteId) return quote;
      const editable = !quote.archivedAt && (quote.status === 'Draft' || quote.status === 'Ready');
      return {
        ...quote,
        companyId: company.id,
        companyName: editable ? company.name : quote.companyName,
        updatedAt: timestamp,
      };
    });
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  linkQuoteContact: (quoteId, contact) => {
    const timestamp = now();
    const quotes = get().quotes.map((quote) => {
      if (quote.id !== quoteId) return quote;
      const editable = !quote.archivedAt && (quote.status === 'Draft' || quote.status === 'Ready');
      return {
        ...quote,
        contactId: contact.id,
        contactName: editable ? contact.name : quote.contactName,
        contactEmail: editable ? (contact.email ?? quote.contactEmail) : quote.contactEmail,
        updatedAt: timestamp,
      };
    });
    persist(quotes, get().activeQuoteId);
    set({ quotes });
  },

  addLine: (quoteId, kind = 'item', sectionId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return '';
    const line = newLine(kind, sectionId);
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, lines: [...quote.lines, line], updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
    return line.id;
  },

  addCatalogLine: (quoteId, kind, patch) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current) || current.documentType === 'pricing-schedule') return '';
    const line: QuoteLine = { ...newLine(kind), ...patch, kind };
    const timestamp = now();
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, lines: [...quote.lines, line], updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history, recentCatalogInsert: { quoteId, lineId: line.id } });
    return line.id;
  },

  updateLine: (quoteId, lineId, patch) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    // Live SF is owned by Takeoffs: a generic line editor cannot desynchronize
    // the measured square feet and the quote amount.
    const sourceLine=current.lines.find(l=>l.id===lineId);
    if(sourceLine&&(isPriceRoundingLine(sourceLine)||isUnitBillingLine(sourceLine)||projectCostMetadata(sourceLine)||sourceLine===sourcingStateLine(current)))return;
    if((patch.internalOnlyCost??sourceLine?.internalOnlyCost)===true)
      patch={...patch,internalOnlyCost:true,pricingMode:'none',customerVisible:false};
    if(sourceLine?.quantitySource?.syncMode==='live'
      &&Object.prototype.hasOwnProperty.call(patch,'quantity'))return;
    // A managed fixture is a whole item count, not an arbitrary rate quantity.
    // Reject the same invalid counts as the Takeoffs editor before either
    // representation is changed.
    if(sourceLine?.takeoffSinkId&&Object.prototype.hasOwnProperty.call(patch,'quantity')){
      const section=current.sections.find(item=>item.id===sourceLine.sectionId);
      const sink=section?.scope?.takeoffSinks?.find(item=>item.id===sourceLine.takeoffSinkId);
      if(!section || !validTakeoffRowQuantity({count:patch.quantity??0,quantityBasis:sink?.quantityBasis},section))return;
    }
    const history = historyPatch(get(), quoteId, current);
    const synchronized = syncManagedSinkLineEdit(current,lineId,patch);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? {
          ...quote,
          sections: synchronized.sections,
          lines: synchronized.lines.map((line) => line.id === lineId ? { ...line, ...patch } : line),
          updatedAt: timestamp,
        }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  setGeneralLineOrder: (quoteId, lineIds) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const updated = setQuoteGeneralLineOrder(current, lineIds);
    if (updated === current) return;
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? { ...updated, updatedAt: now() } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  reorderLine: (quoteId, lineId, direction) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const updated = reorderQuoteLine(current, lineId, direction);
    if (updated === current) return;
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? { ...updated, updatedAt: now() } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  duplicateScopeRows:(quoteId,rows)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return 0;
    const result=duplicateQuoteScopeRows(current,rows);
    if(!result)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return result.duplicated;
  },
  bulkScopeRows:(quoteId,rows,operation,targetSectionId)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||!rows.length)return 0;
    if(rows.some(ref=>ref.kind==='line'&&current.lines.some(line=>line.id===ref.id&&(isPriceRoundingLine(line)||isUnitBillingLine(line)))))return 0;
    const updated=applyQuoteScopeRowBatch(current,rows,operation,targetSectionId);
    if(updated===current)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    if(operation==='delete'){
      const organizationId=cloudOrganizationId();
      if(organizationId){
        const deleted=current.lines.filter(line=>!updated.lines.some(next=>next.id===line.id));
        void Promise.all(deleted.map(line=>deleteNormalizedQuoteLine(organizationId,line.id)))
          .catch(reportCloudDeleteError);
      }
    }
    return rows.length;
  },
  moveLine: (quoteId, lineId, sectionId) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    if(current.lines.some(line=>line.id===lineId&&(isPriceRoundingLine(line)||isUnitBillingLine(line))))return;
    const updated = moveQuoteLineToArea(current, lineId, sectionId);
    if (updated === current) return;
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? { ...updated, updatedAt: now() } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  deleteLine: (quoteId, lineId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (current&&(sourcingStateLine(current)?.id===lineId||current.lines.some(l=>l.id===lineId&&isUnitBillingLine(l))))return;
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const organizationId = cloudOrganizationId();
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const safeDelete = unpriceDeletedTakeoffSink(current,lineId);
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, sections: safeDelete.sections, lines: quote.lines.filter((line) => line.id !== lineId), updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
    if (organizationId) void deleteNormalizedQuoteLine(organizationId, lineId).catch(reportCloudDeleteError);
  },

  addSection: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return '';
    const section: QuoteSection = { id: uid('section'), title: 'New area', customerVisible: true, customerDisplayMode: 'detail' };
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, sections: [...quote.sections, section], updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
    return section.id;
  },

  addAreaFromPreset: (quoteId,presetId)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return '';
    const section=sectionFromQuoteAreaPreset(presetId,uid('section'),()=>uid('takeoff'));
    if(!section)return '';
    // One undo step; no default sell lines, sink charges or made-up SF.
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...q,sections:[...q.sections,section],updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return section.id;
  },
  addAreaFromSavedLayout: (quoteId,layout)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return '';
    let section:QuoteSection;
    try{section=instantiateSavedAreaLayout(layout,uid('section'),()=>uid('takeoff'));}
    catch{return '';}
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...q,sections:[...q.sections,section],updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return section.id;
  },
  updateSection: (quoteId, sectionId, patch) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? {
          ...quote,
          sections: quote.sections.map((section) => section.id === sectionId ? { ...section, ...patch } : section),
          updatedAt: timestamp,
        }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },


  /** Delete all selected Areas in one snapshot, with one Undo action. */
  bulkDeleteAreas:(quoteId,sectionIds)=>{
   const q=get().quotes.find(q=>q.id===quoteId);
   if(!q||!quoteIsCommerciallyEditable(q))return 0;
   const ids=new Set(sectionIds),matched=q.sections.filter(s=>ids.has(s.id)&&!isGeneralTakeoffSection(s));
   if(ids.size===0||matched.length!==ids.size)return 0;
   // A manual pool loses its purchasing contract if any participant is removed.
   // Drop that override and let compatible remaining Areas auto-pool again.
   const invalidPools=new Set((q.slabPools??[]).filter(pool=>
    pool.sectionIds.some(id=>ids.has(id))).map(pool=>pool.id));
   const next={...q,updatedAt:now(),
    sections:q.sections.filter(s=>!ids.has(s.id)).map(s=>
     s.scope?.sharedSlabPool&&invalidPools.has(s.scope.sharedSlabPool.id)
      ?{...s,scope:{...s.scope,sharedSlabPool:undefined}}:s),
    slabPools:q.slabPools?.filter(pool=>!invalidPools.has(pool.id)),
    lines:q.lines.filter(l=>!l.sectionId||!ids.has(l.sectionId))};
   const history=historyPatch(get(),quoteId,q);
   const quotes=get().quotes.map(item=>item.id===quoteId?next:item);
   persist(quotes,get().activeQuoteId);set({quotes,...history});
   const org=cloudOrganizationId();
   if(org)void (async()=>{
    await Promise.all(q.lines.filter(l=>l.sectionId&&ids.has(l.sectionId))
     .map(l=>deleteNormalizedQuoteLine(org,l.id)));
    await Promise.all(matched.map(s=>deleteNormalizedQuoteSection(org,s.id)));
   })().catch(reportCloudDeleteError);
   return matched.length;
  },
  /** All handle drags persist once after Done, never while dragging. */
  commitQuoteTableOrder:(quoteId,order)=>{
   const q=get().quotes.find(q=>q.id===quoteId);
   if(!q||!quoteIsCommerciallyEditable(q))return;
   const next=setQuoteTableOrder(q,order);
   if(next===q)return;
   const history=historyPatch(get(),quoteId,q);
   const quotes=get().quotes.map(item=>item.id===quoteId?{...next,updatedAt:now()}:item);
   persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  bulkEditAreas:(quoteId,sectionIds,patch)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||current.documentType==='pricing-schedule')return 0;
    const ids=new Set(sectionIds);
    const valid=current.sections.filter(section=>ids.has(section.id));
    if(valid.length!==ids.size||!valid.length)return 0;
    if(patch.sfRate!==undefined&&(!Number.isFinite(patch.sfRate)||patch.sfRate<0))return 0;
    const areaLines=patch.sfRate===undefined?[]:current.lines.filter(line=>ids.has(line.sectionId??'')
      &&line.pricingMode==='quantity-rate'&&line.quantitySource?.syncMode==='live'
      &&line.quantitySource.field==='countertopSf');
    // Never silently replace a manually entered or multiplier selling method.
    if(patch.sfRate!==undefined&&areaLines.length!==ids.size)return 0;
    if(patch.customerDisplayMode===undefined&&patch.customerVisible===undefined&&patch.sfRate===undefined)return 0;
    const next={...current,updatedAt:now(),
      sections:current.sections.map(section=>ids.has(section.id)?{...section,
        ...(patch.customerDisplayMode!==undefined?{customerDisplayMode:patch.customerDisplayMode}:{}),
        ...(patch.customerVisible!==undefined?{customerVisible:patch.customerVisible}:{})}:section),
      lines:current.lines.map(line=>areaLines.some(a=>a.id===line.id)
        ?{...line,rate:patch.sfRate,rateReference:undefined}:line)};
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?next:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return valid.length;
  },
  bulkEditAreaMaterials:(quoteId,sectionIds,edit)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!canEditTakeoffHierarchy(current))return 0;
    const result=applyQuoteAreaMaterials(current,sectionIds,edit);
    if(!result)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return result.count;
  },
  undoBulkAreaMaterials:(quoteId,after,undoEntry)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||current!==after||!canEditTakeoffHierarchy(current)||
      !quoteIsCommerciallyEditable(current)||get().undoStacks[quoteId]?.at(-1)!==undoEntry)return false;
    get().undoQuote(quoteId);
    return get().undoStacks[quoteId]?.at(-1)!==undoEntry;
  },
  saveProductionBaseline:(quoteId,rates,expected)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    // Never apply a private estimate after access, quote or draft changes.
    if(!current||current!==expected||!canEditTakeoffHierarchy(current)||!quoteIsCommerciallyEditable(current))return 0;
    const plan=planQuoteProductionBaseline(current,rates);
    if(!plan?.areaCount)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...plan.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return plan.areaCount;
  },
  applyQuoteSellingRates:(quoteId,areaIds,settings,expected)=>{
    const state=get(),current=state.quotes.find(quote=>quote.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return false;
    const plan=planQuoteSellingRates(current,areaIds,settings);
    if(!plan.changedCount)return false;
    const history=historyPatch(state,quoteId,current);
    const quotes=state.quotes.map(quote=>quote.id===quoteId?{...plan.quote,updatedAt:now()}:quote);
    persist(quotes,state.activeQuoteId);set({quotes,...history});
    return true;
  },
  applyAreaSellingRate:(quoteId,areaId,margin,expected)=>{
    const state=get(),current=state.quotes.find(quote=>quote.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return false;
    const plan=planAreaSellingRate(current,areaId,margin);
    if(!plan.quote||plan.quote===current)return false;
    const history=historyPatch(state,quoteId,current);
    const quotes=state.quotes.map(quote=>quote.id===quoteId?{...plan.quote,updatedAt:now()}:quote);
    persist(quotes,state.activeQuoteId);set({quotes,...history});
    return true;
  },
  saveQuoteSourcing:(quoteId,edit,expected)=>{
    const state=get(),current=state.quotes.find(quote=>quote.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return false;
    const timestamp=now(),next=writeQuoteSourcing(current,edit,timestamp);
    if(!next)return false;
    const history=historyPatch(state,quoteId,current);
    const quotes=state.quotes.map(quote=>quote.id===quoteId?{...next,updatedAt:timestamp}:quote);
    persist(quotes,state.activeQuoteId);set({quotes,...history});
    return true;
  },
  saveProjectCost:(quoteId,lineId,input,expected)=>{
    const state=get(),current=state.quotes.find(quote=>quote.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return false;
    const next=writeProjectCost(current,lineId,input);
    if(!next)return false;
    const history=historyPatch(state,quoteId,current);
    const quotes=state.quotes.map(quote=>quote.id===quoteId?{...next,updatedAt:now()}:quote);
    persist(quotes,state.activeQuoteId);set({quotes,...history});
    return true;
  },
  saveReviewCostEdits:(quoteId,areaId,edits,expected)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current)||!quoteIsCommerciallyEditable(current))return false;
    const next=applyReviewCostEdits(current,areaId,edits);
    if(!next)return false;
    if(next===current)return true;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...next,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return true;
  },
  undoPricingReviewCosts:(quoteId,after,undoEntry)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||current!==after||!canEditTakeoffHierarchy(current)||
      !quoteIsCommerciallyEditable(current)||get().undoStacks[quoteId]?.at(-1)!==undoEntry)return false;
    get().undoQuote(quoteId);
    return get().undoStacks[quoteId]?.at(-1)!==undoEntry;
  },
  addSlabPool:(quoteId,sectionIds,spec)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||current.documentType==='pricing-schedule')return false;
    const pool=createQuoteSlabPool(current,sectionIds,spec);
    if(!pool)return false;
    const history=historyPatch(get(),quoteId,current);
    const next={...current,slabPools:[...(current.slabPools??[]),pool],
      sections:current.sections.map(section=>pool.sectionIds.includes(section.id)
        ?{...section,scope:{...section.scope,sharedSlabPool:pool}}:section),
      updatedAt:now()};
    const quotes=get().quotes.map(q=>q.id===quoteId?next:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});return true;
  },
  removeSlabPool:(quoteId,poolId)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||!current.slabPools?.some(p=>p.id===poolId))return;
    const history=historyPatch(get(),quoteId,current);
    const next={...current,slabPools:current.slabPools.filter(p=>p.id!==poolId),
      sections:current.sections.map(section=>section.scope?.sharedSlabPool?.id===poolId
        ?{...section,scope:{...section.scope,sharedSlabPool:undefined}}:section),
      updatedAt:now()};
    const quotes=get().quotes.map(q=>q.id===quoteId?next:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  setAllCustomerDisplayModes: (quoteId, mode) => {
    const current=get().quotes.find(quote=>quote.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||!current.sections.length)return;
    const same=current.sections.every(section=>
      (section.customerDisplayMode==='summary'?'summary':'detail')===mode);
    if(same)return;
    const history=historyPatch(get(),quoteId,current);
    const timestamp=now();
    const quotes=get().quotes.map(quote=>quote.id===quoteId?{
      ...quote,sections:quote.sections.map(section=>({...section,customerDisplayMode:mode})),
      updatedAt:timestamp,
    }:quote);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
  },

  detachTakeoff: (quoteId, sectionId) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const updated = detachQuoteTakeoff(current, sectionId);
    if (updated === current) return;
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? {...updated,updatedAt:now()} : quote);
    persist(quotes, get().activeQuoteId);
    set({quotes,...history});
  },
  selectTakeoffMaterial: (quoteId, sectionId, label, reference) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||!current.sections.some(area=>area.id===sectionId))return;
    const materialUpdated=patchQuoteTakeoffMaterial(current,sectionId,label.slice(0,300),reference);
    const updated={...(reference?.materialId?upsertProjectMaterial(materialUpdated,label,reference):materialUpdated),updatedAt:now()};
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(quote=>quote.id===quoteId?updated:quote);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
  },
  applyJobSelections: (quoteId, options) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return;
    const updated=applyJobSelectionsToQuote(current,options);
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
  },
  pinProjectMaterial: (quoteId, label, reference) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return;
    const updated=upsertProjectMaterial(current,label,reference);
    if(updated===current)return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  unpinProjectMaterial: (quoteId, materialId) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...q,projectMaterials:(q.projectMaterials??[]).filter(m=>m.id!==materialId),updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  ensureGeneralTakeoff: (quoteId) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return '';
    const existing=current.sections.find(s=>s.title==='General takeoffs');
    if(existing)return existing.id;
    const id=uid('section');
    const section:QuoteSection={id,title:'General takeoffs',customerVisible:true,customerDisplayMode:'detail'};
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...q,sections:[section,...q.sections],updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return id;
  },
  splitTakeoff: (quoteId, sectionId, pieceIds, title) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||!pieceIds.length)return '';
    const updated=splitTakeoffPieces(current,sectionId,pieceIds,title);
    if(updated===current)return '';
    const id=updated.sections.find(s=>!current.sections.some(old=>old.id===s.id))?.id??'';
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return id;
  },
  setTakeoffRate: (quoteId, sectionId, value, reference) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current)||current.documentType==='pricing-schedule')return;
    if(value!==undefined&&(!Number.isFinite(value)||value<0))return;
    const updated=ensureSmartTakeoffLine(current,sectionId);
    const candidate=updated.lines.find(l=>l.sectionId===sectionId
      &&l.quantitySource?.field==='countertopSf'&&l.quantitySource.syncMode==='live');
    if(!candidate)return;
    const lines=updated.lines.map(l=>l.id===candidate.id
      ?{...l,rate:value,rateReference:reference}:l);
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,lines,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  updateTakeoffSinks: (quoteId, sectionId, sinks) => {
    const current=get().quotes.find(quote=>quote.id===quoteId);
    const section=current?.sections.find(item=>item.id===sectionId);
    if(!current||!section||!quoteIsCommerciallyEditable(current)||sinks.length>100
       ||sinks.some(sink=>!validTakeoffRowQuantity(sink,section)
         ||(sink.unitPrice!==undefined&&(!Number.isFinite(sink.unitPrice)||sink.unitPrice<0))))return;
    const updated=patchQuoteTakeoffSinks(current,sectionId,sinks);
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(quote=>quote.id===quoteId?updated:quote);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
  },
  setTakeoffSinkCharge: (quoteId,sectionId,sinkId,include)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return;
    const next=setQuoteTakeoffSinkCharge(current,sectionId,sinkId,include);
    if(next===current)return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?next:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  importCadTakeoffAreas:(quoteId,groups,acknowledgeMatches)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!canEditTakeoffHierarchy(current))return 0;
    const result=appendCadHierarchy(current,groups,acknowledgeMatches);
    if(!result)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});return result.count;
  },
  addTakeoffLayoutArea:(quoteId,layout,areaName)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!canEditTakeoffHierarchy(current))return false;
    const next=appendLayoutArea(current,layout,areaName);
    if(!next)return false;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...next,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});return true;
  },
  changeTakeoffLayoutOccurrences:(quoteId,layoutId,rows,variant,expected)=>{
    const state=get(),current=state.quotes.find(q=>q.id===quoteId);
    if(!current||current!==expected||!canEditTakeoffHierarchy(current))return 'The quote changed. Reopen the assignments and try again.';
    const result=changeLayoutOccurrences(current,layoutId,rows,variant);
    if('error' in result)return result.error;
    if(result.quote===current)return;
    const history=historyPatch(state,quoteId,current);
    const quotes=state.quotes.map(q=>q===current?{...result.quote,updatedAt:now()}:q);
    persist(quotes,state.activeQuoteId);set({quotes,...history});
  },
  changeTakeoffLayoutQuantity:(quoteId,layoutId,quantity)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!canEditTakeoffHierarchy(current))return 'This layout is no longer editable.';
    const result=changeLayoutQuantity(current,layoutId,quantity);
    if('error' in result)return result.error;
    if(result.quote===current)return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  setAreaFabricationDefaults:(quoteId,sectionId,defaults,pieceIds)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return;
    const next=patchAreaFabricationDefaults(current,sectionId,defaults,pieceIds);
    if(next===current)return;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...next,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
  },
  updateTakeoffPieces: (quoteId, sectionId, pieces) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    const section=current?.sections.find(item=>item.id===sectionId);
    if (!current || !section || !quoteIsCommerciallyEditable(current)
      || pieces.some(piece=>piece.quantityBasis && !validTakeoffRowQuantity(piece,section))) return;
    // Measuring an Area never changes how the salesperson chose to present it.
    // New Areas (including General takeoffs) start itemized by default.
    const measured=patchQuoteTakeoff(current,sectionId,pieces);
    const updated={...ensureSmartTakeoffLine(measured,sectionId),updatedAt:now()};
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId ? updated : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },
  addTakeoffLine: (quoteId, sectionId) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return '';
    const updated=ensureSmartTakeoffLine(current,sectionId,true);
    const line=updated.lines.find(l=>l.sectionId===sectionId
      &&l.quantitySource?.field==='countertopSf'&&l.quantitySource.syncMode==='live');
    if(updated===current)return line?.id??'';
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId?{...updated,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);set({quotes,...history});
    return line?.id??'';
  },
  duplicateAreas:(quoteId,sourceAreaIds)=>{
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return 0;
    const result=duplicateQuoteAreas(current,sourceAreaIds);
    if(!result)return 0;
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return result.newAreaIds.length;
  },
  duplicateArea: (quoteId, sourceAreaId) => {
    const current=get().quotes.find(q=>q.id===quoteId);
    if(!current||!quoteIsCommerciallyEditable(current))return '';
    const duplicate=duplicateQuoteArea(current,sourceAreaId);
    if(!duplicate)return '';
    const history=historyPatch(get(),quoteId,current);
    const quotes=get().quotes.map(q=>q.id===quoteId
      ?{...duplicate.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return duplicate.newAreaId;
  },
  copyAreaFromQuote:(targetQuoteId,sourceQuoteId,sourceAreaId,includeSellingPrices=false)=>{
    const target=get().quotes.find(q=>q.id===targetQuoteId);
    const source=get().quotes.find(q=>q.id===sourceQuoteId);
    if(!target||!source||!quoteIsCommerciallyEditable(target)||
       target.documentType==='pricing-schedule'||target.id===source.id)return '';
    const copy=copyQuoteAreaFromSource(target,source,sourceAreaId,includeSellingPrices);
    if(!copy)return '';
    const history=historyPatch(get(),targetQuoteId,target);
    const quotes=get().quotes.map(q=>q.id===targetQuoteId
      ?{...copy.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return copy.newAreaId;
  },
  copyAreasFromQuote:(targetQuoteId,sourceQuoteId,sourceAreaIds,includeSellingPrices=false)=>{
    const target=get().quotes.find(q=>q.id===targetQuoteId);
    const source=get().quotes.find(q=>q.id===sourceQuoteId);
    if(!target||!source||!quoteIsCommerciallyEditable(target)||
       target.documentType==='pricing-schedule'||target.id===source.id)return 0;
    const result=copyQuoteAreasFromSource(target,source,sourceAreaIds,includeSellingPrices);
    if(!result)return 0;
    const history=historyPatch(get(),targetQuoteId,target);
    const quotes=get().quotes.map(q=>q.id===targetQuoteId
      ?{...result.quote,updatedAt:now()}:q);
    persist(quotes,get().activeQuoteId);
    set({quotes,...history});
    return result.newAreaIds.length;
  },
  reorderSection: (quoteId, sectionId, targetSectionId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current) || sectionId === targetSectionId) return;
    const sections = [...current.sections];
    const fromIndex = sections.findIndex((section) => section.id === sectionId);
    const targetIndex = sections.findIndex((section) => section.id === targetSectionId);
    if (fromIndex < 0 || targetIndex < 0) return;
    const [moved] = sections.splice(fromIndex, 1);
    if (!moved) return;
    sections.splice(targetIndex, 0, moved);
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, sections, updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  setSectionOrder: (quoteId, orderedIds) => {
    const current = get().quotes.find(quote => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const updated = setQuoteAreaOrder(current, orderedIds);
    if (updated === current) return;
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? { ...updated, updatedAt: now() } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  deleteSection: (quoteId, sectionId, disposition = 'transfer') => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const updated = disposition === 'delete'
      ? deleteQuoteAreaWithContents(current, sectionId)
      : deleteQuoteAreaToGeneral(current, sectionId);
    if (updated === current) return;
    const organizationId = cloudOrganizationId();
    const history = historyPatch(get(), quoteId, current);
    const quotes = get().quotes.map(quote => quote.id === quoteId
      ? { ...updated, updatedAt: now() } : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
    if (organizationId) void (async () => {
      if (disposition === 'delete') {
        await Promise.all(current.lines.filter(line => line.sectionId === sectionId)
          .map(line => deleteNormalizedQuoteLine(organizationId, line.id)));
      }
      await deleteNormalizedQuoteSection(organizationId, sectionId);
    })().catch(reportCloudDeleteError);
  },

  setCustomerColumns: (quoteId, patch) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current || !quoteIsCommerciallyEditable(current)) return;
    const history = historyPatch(get(), quoteId, current);
    const timestamp = now();
    const quotes = get().quotes.map((quote) => quote.id === quoteId
      ? { ...quote, customerColumns: { ...quote.customerColumns, ...patch }, updatedAt: timestamp }
      : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes, ...history });
  },

  recordSent: async (quoteId,expectedDraftKey) => {
    const initial = get().quotes.find((quote) => quote.id === quoteId);
    assertMatchingApprovedDraft(initial,expectedDraftKey);
    if (!initial || (initial.status !== 'Draft' && initial.status !== 'Ready')) return;
    const auth = useAuthStore.getState();
    if (supabase && auth.mode === 'cloud' && auth.organizationId) {
      const { data: mayIssue, error: permissionError } = await supabase.rpc('can_issue_team_quote', {
        target_organization: auth.organizationId,
      });
      if (permissionError) throw permissionError;
      if (mayIssue !== true) throw new Error('Your team role can prepare estimates but cannot issue customer quotes. Ask your administrator for Salesperson or General Member access.');
    }
    if (initial.documentType === 'pricing-schedule') validatePricingScheduleForSend(initial.pricingSchedule);
    else assertQuoteHasNoPricingBlockers(initial);

    const identity = await assignCommercialIdentity(initial, {
      schemaVersion: 2,
      quotes: get().quotes,
      activeQuoteId: get().activeQuoteId,
    });

    const current = get().quotes.find((quote) => quote.id === quoteId);
    assertMatchingApprovedDraft(current,expectedDraftKey);
    if (!current || (current.status !== 'Draft' && current.status !== 'Ready')) return;
    // Revalidate after the asynchronous number assignment. The quote may have
    // changed while the server request was in progress.
    if (current.documentType === 'pricing-schedule') validatePricingScheduleForSend(current.pricingSchedule);
    else assertQuoteHasNoPricingBlockers(current);

    const timestamp = now();
    let sentQuote: Quote = {
      ...current,
      quoteNumber: identity.quoteNumber,
      changeOrderNumber: identity.changeOrderNumber,
      status: 'Sent',
      sentAt: timestamp,
      updatedAt: timestamp,
    };
    const crmIdentity = applyQuoteSent(sentQuote);
    sentQuote = { ...sentQuote, ...crmIdentity };
    const alreadyCaptured = current.history.some((item) => item.revision === current.revision);
    sentQuote = {
      ...sentQuote,
      history: alreadyCaptured ? current.history : [...current.history, createQuoteRevisionSnapshot(sentQuote, timestamp, 'Sent')],
    };
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? sentQuote : quote);
    // Never display a successfully Sent quote locally until the cloud
    // confirms that the numbered revision was durably persisted.
    if (supabase && auth.mode === 'cloud' && auth.organizationId) {
      await syncNormalizedQuotes(auth.organizationId, {
        schemaVersion: 2,
        quotes,
        activeQuoteId: get().activeQuoteId,
      });
      // A stale-write guard can skip an update. Confirm the authoritative
      // server status and frozen revision before displaying "Sent" locally.
      const {data:serverQuote,error:serverError}=await supabase.from('quotes')
        .select('status,quote_number,revision').eq('organization_id',auth.organizationId)
        .eq('id',quoteId).single();
      if(serverError||!serverQuote||serverQuote.status!=='Sent'
        ||serverQuote.quote_number!==sentQuote.quoteNumber
        ||Number(serverQuote.revision)!==sentQuote.revision)
        throw new Error('Quote was not confirmed as Sent in the cloud. Keep the draft and retry.');
      const {data:frozen,error:freezeError}=await supabase.from('quote_revisions')
        .select('revision').eq('organization_id',auth.organizationId)
        .eq('quote_id',quoteId).eq('revision',sentQuote.revision).single();
      if(freezeError||!frozen)
        throw new Error('Quote revision was not confirmed saved in the cloud. Please retry.');
    }
    // Cloud confirmation can take seconds; another quote may have been
    // edited or the user may have switched documents in the meantime.
    // Finalize only the original unchanged draft against the LATEST store
    // snapshot. Never replace all the quotes with a stale pre-await array.
    const latestAuth=useAuthStore.getState();
    if(auth.mode==='cloud'&&(latestAuth.mode!==auth.mode||
      latestAuth.organizationId!==auth.organizationId||
      latestAuth.user?.id!==auth.user?.id))
      throw new Error('Your SalesShop workspace changed during issuance. Check the cloud quote before retrying.');
    const finalDocument=mergeConfirmedSentQuote({
      schemaVersion:2,
      quotes:get().quotes,
      activeQuoteId:get().activeQuoteId,
    },current,sentQuote);
    persist(finalDocument.quotes,finalDocument.activeQuoteId);
    set({ quotes: finalDocument.quotes });
  },

  createRevision: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    if (!current) return;
    const timestamp = now();
    const date = localDateKey();
    if (!quoteCanCreateRevision(current)) return;
    const alreadyCaptured = current.history.some((item) => item.revision === current.revision);
    const history = alreadyCaptured ? current.history : [...current.history, createQuoteRevisionSnapshot(current, timestamp)];
    const revised: Quote = {
      ...current,
      revision: current.revision + 1,
      revisionLabel: '',
      quoteDate: date,
      status: 'Draft',
      history,
      sentAt: undefined,
      viewedAt: undefined,
      signedAt: undefined,
      updatedAt: timestamp,
    };
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? revised : quote);
    persist(quotes, get().activeQuoteId);
    set({ quotes });
    recordRevisionCreated(revised);
  },

  undoQuote: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    const past = get().undoStacks[quoteId] ?? [];
    const targetSnapshot = past.at(-1);
    if (!current || !targetSnapshot || !quoteIsCommerciallyEditable(current)) return;

    const target: Quote = { ...structuredClone(targetSnapshot), updatedAt: now() };
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? target : quote);
    const undoStacks = { ...get().undoStacks, [quoteId]: past.slice(0, -1) };
    const redoStacks = {
      ...get().redoStacks,
      [quoteId]: [...(get().redoStacks[quoteId] ?? []), structuredClone(current)].slice(-QUOTE_HISTORY_LIMIT),
    };
    persist(quotes, get().activeQuoteId);
    set({ quotes, undoStacks, redoStacks });
    void reconcileQuoteSnapshotInCloud(current, target, {
      schemaVersion: 2,
      quotes,
      activeQuoteId: get().activeQuoteId,
    }).catch(reportCloudDeleteError);
  },

  redoQuote: (quoteId) => {
    const current = get().quotes.find((quote) => quote.id === quoteId);
    const future = get().redoStacks[quoteId] ?? [];
    const targetSnapshot = future.at(-1);
    if (!current || !targetSnapshot || !quoteIsCommerciallyEditable(current)) return;

    const target: Quote = { ...structuredClone(targetSnapshot), updatedAt: now() };
    const quotes = get().quotes.map((quote) => quote.id === quoteId ? target : quote);
    const redoStacks = { ...get().redoStacks, [quoteId]: future.slice(0, -1) };
    const undoStacks = {
      ...get().undoStacks,
      [quoteId]: [...(get().undoStacks[quoteId] ?? []), structuredClone(current)].slice(-QUOTE_HISTORY_LIMIT),
    };
    persist(quotes, get().activeQuoteId);
    set({ quotes, undoStacks, redoStacks });
    void reconcileQuoteSnapshotInCloud(current, target, {
      schemaVersion: 2,
      quotes,
      activeQuoteId: get().activeQuoteId,
    }).catch(reportCloudDeleteError);
  },
};
});
