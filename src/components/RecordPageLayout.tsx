import { useRef, type ReactNode } from 'react';
import {RecordInlineEditScope} from './RecordInlineEditScope';

/** Section jump animation respects browser accessibility preferences. */
export function recordJumpScrollBehavior(reducedMotion:boolean):ScrollBehavior{
 return reducedMotion?'auto':'smooth';
}

/** Shared record sections. Company and Person pages use identical chrome and tokens. */
export function RecordCard({ title, extra, children }: { title: string; extra?: ReactNode; children: ReactNode }) {
  return <section className="connections-record-panel">
    <header><h2>{title}</h2>{extra}</header>
    <div className="connections-record-panel-body">{children}</div>
  </section>;
}

export function RecordProperty({ label, children }: { label: string; children: ReactNode }) {
  return <div className="connections-record-property"><span>{label}</span><strong>{children}</strong></div>;
}


/** Reusable entity record shell: one scroll surface, three responsive information regions. */
export function RecordPageLayout({
  entityType, recordKey, recordTypeLabel, collectionLabel, title, companyName, badge, headerShortcuts, actions, onBack, backLabel='Records', left, center, right,
}: {
  entityType: 'company' | 'person' | 'project';
  /** Stable database ID: reset editor state on record changes, not renaming. */
  recordKey?:string;
  recordTypeLabel?: string;
  collectionLabel?: string;
  title: string;
  /** Associated company is context, not a redundant record-type label. */
  companyName?: string;
  badge?: ReactNode;
  headerShortcuts?:ReactNode;
  actions?: ReactNode;
  onBack: () => void;
  backLabel?: string;
  left: ReactNode;
  center: ReactNode;
  right: ReactNode;
}) {
  const detailsRef = useRef<HTMLElement>(null);
  const recordsRef = useRef<HTMLDivElement>(null);
  const relatedRef = useRef<HTMLElement>(null);
  const jumpTo = (area: 'details' | 'records' | 'related') => {
    const element = area === 'details' ? detailsRef.current : area === 'records' ? recordsRef.current : relatedRef.current;
    if(!element)return;
    const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
    element.scrollIntoView({ behavior: recordJumpScrollBehavior(reducedMotion), block: 'start' });
    // Give keyboard and screen-reader users the destination, not only a
    // visual scroll. preventScroll preserves the smooth navigation animation.
    element.focus({ preventScroll: true });
  };
  return <RecordInlineEditScope key={entityType+':'+(recordKey??title)}><section className="connections-record-page" data-record-type={entityType} aria-label={(recordTypeLabel ?? (entityType === 'project' ? 'Deal' : entityType)) + ' record'}>
    <nav className="connections-record-breadcrumb" aria-label="Breadcrumb">
      <button type="button" onClick={onBack}>← {backLabel}</button>
      <span aria-hidden="true">/</span>
      <span>{collectionLabel ?? (entityType === 'company' ? 'Companies' : entityType === 'person' ? 'People' : 'Deals')}</span>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{title}</span>
    </nav>
    <header className="connections-record-header">
      {companyName && <p className="connections-record-company">{companyName}</p>}
      <div className="connections-record-title-row">
        <div className="connections-record-heading">
          <h1>{title}</h1>
          {headerShortcuts && <div className="ss-record-header-shortcuts">{headerShortcuts}</div>}
          {badge && <div className="connections-record-badges">{badge}</div>}
        </div>
        {actions && <div className="connections-record-actions ss-record-page-actions">{actions}</div>}
      </div>
    </header>
    <nav className="connections-record-jump-nav" aria-label="Jump to record section">
      <button type="button" onClick={() => jumpTo('details')}>Details</button>
      <button type="button" onClick={() => jumpTo('records')}>Records</button>
      <button type="button" onClick={() => jumpTo('related')}>Related</button>
    </nav>
    <div className="connections-record-columns">
      <aside ref={detailsRef} className="connections-record-properties" aria-label="Record details" tabIndex={-1}>{left}</aside>
      <div ref={recordsRef} className="connections-record-center" role="region" aria-label="Linked records" tabIndex={-1}>{center}</div>
      <aside ref={relatedRef} className="connections-record-related" aria-label="Related records" tabIndex={-1}>{right}</aside>
    </div>
  </section></RecordInlineEditScope>;
}
