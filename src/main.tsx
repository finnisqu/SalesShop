import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { AuthGate } from './components/AuthGate';
import { DeveloperPlaygroundGate } from './components/DeveloperPlaygroundGate';
import { isDeveloperPlaygroundRoute } from './lib/developerPlayground';
import { PublicQuotePage } from './components/PublicQuotePage';
import { appRelativePath } from './lib/appUrl';
import {recordSalesShopBoot} from './services/appLifecycleDiagnostics';
import {stageGmailRedirectCallback} from './services/gmailRedirect389';
import './design-system/tokens.css';
import './design-system/primitives.css';
import './index.css';
import './auth.css';
import './pricing-schedule-builder.css';
import './pricing-rate-sheet.css';
import './pricing-rate-book-import.css';
import './pricing-schedule-refinements.css';
import './quote-crm-fields.css';
import './customer-document-brand.css';
import './account-forecast.css';
import './mobile.css';
import './mobile-demo-polish.css';
import './mobile-board-carousel.css';
import './global-search.css';
import './quick-create.css';
import './mobile-ui-unification.css';
import './mobile-quote-qc.css';
import './quote-document-setup.css';
import './mobile-pricing-containment.css';
import './mobile-document-navigation.css';
import './material-reference-variants.css';
import './material-stock-program.css';
import './board-scroll-controls.css';
import './quote-line-reorder.css';
import './quote-material-lines.css';
import './rates-usability.css';
import './rates-workspace-unification.css';
import './materials-workspace.css';
import './sinks-workspace.css';
import './materials-suppliers.css';
import './mobile-app-shell.css';
import './rates-mobile-reference.css';
import './mobile-catalog-reference.css';
import './mobile-workspaces-batch3.css';
import './mobile-qc-batch4.css';
import './mobile-materials-sort.css';
import './settings-workspace.css';
import './mobile-qc-batch5.css';
import './catalog-quote-integration.css';
import './quote-crm-batch7.css';
import './connections-workspace.css';
import './team-access.css';
// Last-stage legacy foreground bridge until all workspaces use design tokens.
import './appearance-contrast.css';
// Scoped UI Foundation Batch 3 Settings adapter (after legacy theme bridges).
import './design-system/settings-adapter.css';
// Batch 4 Connections palette/layout adapter, scoped after legacy theme fixes.
import './design-system/connections-adapter.css';
// UI Foundation Batch 5A Catalog shell; embedded catalog tools remain specialized.
import './design-system/catalog-adapter.css';
// Batch 5B Materials UI; scoped after the Catalog shell and legacy palette fixes.
import './design-system/materials-adapter.css';
// UI Foundation Batch 5C Sinks: route-scoped forms, product cards and mobile sheet.
import './design-system/sinks-adapter.css';
// UI Foundation Batch 5D Rates: shared lookup filters, editor and mobile cards.
import './design-system/rates-adapter.css';
// UI Foundation Batch 5E Suppliers: directory, forms and pricing publication history.
import './design-system/suppliers-adapter.css';
// Batch 6 Catalog-wide visual, scroll, and palette QC after all section adapters.
import './design-system/catalog-qc.css';
// UI Foundation Batch 7: Board, Quotes internal workspace, Notebook chrome.
import './design-system/board-adapter.css';
import './design-system/quotes-adapter.css';
import './design-system/notebook-chrome-adapter.css';
// Batch 8: Viewer / Owner preview parity and compact role escape.
import './design-system/restricted-view-adapter.css';
// Batch 9: Quotes estimating editor form and popover foundation; exclude customer paper.
import './design-system/quote-editor-adapter.css';
// Batch 10C: late opt-in corrections for Board and internal quote fields.
import './design-system/batch-10c.css';
// Batch 10D: consistent global toolbar actions on mobile Quotes.
import './design-system/batch-10d.css';
// Batch 11: owner/admin Team Quotes reference view and reporting groups.
import './design-system/batch-11-quotes.css';
// P2: ownership transfer within Team Settings, never in customer documents.
import './design-system/ownership-transfer.css';
// Takeoffs Lite is the final internal Quotes overlay (never customer paper).
import './quote-takeoffs-lite.css';
// Opt-in mobile-only Quotes Beta. Existing Quotes remains the default.
import './quotes-mobile-beta.css';
// Beta measurement sheet: scroll-away Area header, sticky tabs and splash popovers.
import './quotes-mobile-measure-grid.css';
// Dense Materials/Sinks and non-overlapping Rates chooser (mobile Quotes Beta only).
import './quotes-mobile-materials-pricing.css';
// Area/piece fabrication preferences and optional faucet drilling controls.
import './quotes-mobile-fabrication-options.css';
// Sticky Quotes Beta header/Selections sheet and aligned Accounts mobile Board shell.
import './quotes-mobile-sticky-selections.css';
// Stock / Builder Level 0–8 quote RATE presets use the existing material pricing guide.
import './quotes-mobile-builder-levels.css';
// Draft review and issue readiness audit (mobile Quotes Beta).
import './quotes-mobile-audit.css';
// Mobile Quotes Beta area progression and duplication shortcuts.
import './quotes-mobile-speed.css';
import './quotes-mobile-details.css';
// Opted-in desktop Quotes Beta shares the mobile workflow and quote records.
import './quotes-beta-desktop.css';
import './quotes-beta-structure.css';
import './quotes-beta-management.css';
import './quotes-beta-preview-edit.css';
import './quotes-beta-overlays.css';
import './customer-quote-polish.css';
import './quotes-beta-batch-b.css';
import './quote-mobile-chrome.css';
import './mobile-profile-quote-toolbar.css';
import './quote-mobile-footer-dock.css';
import './mobile-quote-visual-polish.css';
import './mobile-takeoff-workbook.css';
import './mobile-takeoff-cleanup.css';
import './mobile-area-summary-v2.css';
import './mobile-area-review-parity.css';
// Final targeted mobile consistency and safe-area overrides.
import './mobile-consistency-pass.css';
// Compact workspace rhythm shared by Tasks, Connections, Board and Catalog.
import './workspace-refinement-v1.css';
// One desktop scale, content width, and toolbar placement across internal workspaces.
import './design-system/workspace-visual-system-v2.css';
// Board columns own vertical scrolling; optional compact cards and collapsible stages.
import './board-layout-v3.css';
// Board-style title / tabs / actions row, scoped to Connections directories.
import './connections-header-v2.css';
// Desktop workbook/list scroll owners reserve a right gutter across views.
import './workbook-scrollbar-gutters.css';
// Fixed six-workspace header geometry and accessible slot-based controls.
import './workspace-header-standard.css';
// Restore Connections-style visual parity for all six workspace headers.
import './workspace-header-parity.css';
// Single compact controls rows in Tasks and the Quotes document library.
import './workspace-table-control-strip.css';
// Single workbook table geometry/density source of truth, applied last.
import './workbook-table-foundation.css';
// Shared desktop menus and bulk-dialog interaction styling.
import './shared-desktop-interactions.css';
// Shared desktop preview/editor identity, close controls and action bars.
import './desktop-preview-record-consistency.css';
// Shared validated fields and honest save/pending states in desktop record editors.
import './desktop-record-form-consistency.css';
// Full-width desktop scrollports with a shared content measure.
import './workspace-scroll-shell-parity.css';
// One desktop control size system for headers, workbooks, and catalog toolbars.
import './workspace-control-parity.css';
// Shared visual surfaces, spacing rhythm, and nested Catalog strip cleanup.
import './workspace-surface-parity.css';
// Shared workbook header/empty-row/pagination styling across directory views.
import './workspace-table-polish.css';
// Shared desktop drawer/preview/bulk-dialog chrome (portals included).
import './workspace-overlay-parity.css';
// Shared popover/menu surfaces (in-app and portaled) without layout changes.
import './workspace-popover-parity.css';
// Common workspace typography and consistent SVG control icon sizing.
import './workspace-type-icon-parity.css';
// Contextual page help, anchored beside each page title.
import './workspace-help.css';
// Mobile command bar, contextual help, and themed navigation parity.
import './mobile-chrome-parity.css';
// Thumb-friendly mobile Quote Area sheet; preserves existing workbook and editor logic.
import './mobile-quote-panel-parity.css';
// Mobile Board, Tasks, Connections and Catalog surface parity.
import './mobile-workspace-parity.css';
// Mobile keyboard-safe Task, CRM bulk editing and related-record sheets.
import './mobile-form-sheet-parity.css';
// Matching mobile record and quick-preview bottom sheets.
import './mobile-preview-sheet-parity.css';
// Mobile task inline priority and today shortcuts.
import './mobile-task-inline.css';
// Mobile inline CRM relationship/stage edits and direct record actions.
import './mobile-connections-inline.css';
// Compact Selections sheet and mobile section jumps.
import './mobile-quote-selections-efficiency.css';
// One-tap mobile Quote pricing review navigation and line edit links.
import './mobile-quote-review-efficiency.css';
// Keyboard-safe Quick Quote sheets and measured footer scroll clearance.
import './mobile-quote-viewport-reliability.css';
// Notebook's page navigator and text/rule baseline correction run after global mobile styles.
import './notebook-responsive-polish.css';
// Explicit wide/compact/tablet/phone layout contract, loaded after legacy overrides.
import './workspace-viewport-tiers379.css';
// Last mobile-only keyboard containment pass for shared and legacy forms.
import './mobile-form-keyboard-hotfix.css';

// Remove Google OAuth code/state from the URL before asynchronous auth hydration.
stageGmailRedirectCallback();
recordSalesShopBoot();

const isPublicQuote = appRelativePath().startsWith('/q/');
const isPlayground = !isPublicQuote && isDeveloperPlaygroundRoute();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isPublicQuote ? (
      <PublicQuotePage />
    ) : isPlayground ? (
      <DeveloperPlaygroundGate><App /></DeveloperPlaygroundGate>
    ) : (
      <AuthGate>
        <App />
      </AuthGate>
    )}
  </StrictMode>,
);
