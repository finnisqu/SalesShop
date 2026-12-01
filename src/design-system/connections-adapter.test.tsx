import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SectionTabs, Field, PageHeader, StatusText } from './components';

const page = readFileSync(new URL('../components/Connections.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('./connections-adapter.css', import.meta.url), 'utf8');
const recordsCss = readFileSync(new URL('../connections-record-pages.css', import.meta.url), 'utf8');
const entry = readFileSync(new URL('../main.tsx', import.meta.url), 'utf8');
const headerCss = readFileSync(new URL('../workspace-header-standard.css', import.meta.url), 'utf8');
const nav = readFileSync(new URL('../components/RecordsSectionNav.tsx', import.meta.url), 'utf8');
const sharedHeader = readFileSync(new URL('../components/WorkspaceHeader.tsx', import.meta.url), 'utf8');
const gutterCss = readFileSync(new URL('../workbook-scrollbar-gutters.css', import.meta.url), 'utf8');
const scrollShellCss = readFileSync(new URL('../workspace-scroll-shell-parity.css', import.meta.url), 'utf8');

describe('Connections foundation — privacy-first navigation', () => {
  it('uses shared section navigation for directory links', () => {
    const items = [
      { id:'companies',label:'Companies',description:'Accounts & partners' },
      { id:'people',label:'People',description:'Contacts' },
      { id:'deals',label:'Deals',description:'Opportunities & jobs' },
    ] as const;
    const html = renderToStaticMarkup(<SectionTabs aria-label="Connections sections"
      items={items} selected="companies" onSelect={() => {}} className="connections-tabs" />);
    expect(html).toContain('class="ss-section-tabs connections-tabs"');
    expect(html).toContain('aria-label="Connections sections"');
    expect(html).toContain('aria-current="page"');
    expect(html).toContain('Accounts &amp; partners');
    expect((html.match(/aria-current="page"/g) ?? [])).toHaveLength(1);
    expect((html.match(/type="button"/g) ?? [])).toHaveLength(items.length);
  });

  it('composes the readable header and accessible directory fields without reporting panels', () => {
    const header = renderToStaticMarkup(<PageHeader className="connections-heading"
      eyebrow="SalesShop" title="Connections" description="Relationships" />);
    expect(header).toContain('ss-page-header__title');
    expect(header).toContain('connections-heading');
    expect(header).toContain('Relationships');
    const field = renderToStaticMarkup(<Field id="connections-directory-search" label="Search companies">
      {(props) => <input {...props} type="search" value="stone" readOnly />}
    </Field>);
    expect(field).toContain('for="connections-directory-search"');
    expect(field).toContain('id="connections-directory-search"');
    expect(field).toContain('type="search"');
    expect(renderToStaticMarkup(<StatusText state="empty">No people match</StatusText>)).toContain('role="status"');
  });

  it('keeps CRM creation, search, filters, quote links and an optional history utility', () => {
    for (const code of [
      "'companies'", "'people'", "'deals'", '<RecordsSectionNav', '<WorkspaceHeader', '<StatusText',
      "resolveCompany(name,newCompanyRelationship==='partner'?'non-customer':'customer')", 'createContact({', 'previewRecord(\'person\'', 'openPerson(id)',
      'previewRecord(\'company\'', 'previewRecord(\'deal\'',
      'counts.quotesByCompany.get(c.id)', 'counts.quotesByDeal.get(project.id)',
      'setCompanyFilter', 'setQuery', 'onSelect={chooseTab}',
    ]) expect(page, `Missing Connections capability: ${code}`).toContain(code);
    expect(page).not.toContain("id: 'overview'");
    expect(nav).toContain("id:'activity',label:'Activity'");
    expect(nav).toContain('RECORDS_MORE_TABS.map');
    expect(page).not.toContain('<Dashboard />');
    expect(page).not.toContain('connections-workspace-summary');
  });

  it('preserves design tokens and legacy dashboard styles without rendering that dashboard', () => {
    expect(css).toContain('.sales-app.view-dashboard');
    for (const part of ['.connections-tabs.ss-section-tabs',
      '.connections-record','.dashboard-kpi','.dashboard-panel',
      '.connections-directory-toolbar .ss-field','.connections-overview']) {
      expect(css, `Missing preserved design contract for ${part}`).toContain(part);
    }
    expect(css).toContain('--ss-connections-ink');
    expect(css).toContain('--ss-connections-card');
    expect(css).toContain('overflow-y:auto');
    expect(css).not.toContain('calc(100dvh - 50px)');
    expect(css).not.toContain('!important');
    expect(entry.indexOf("import './design-system/connections-adapter.css'"))
      .toBeGreaterThan(entry.indexOf("import './appearance-contrast.css'"));
    expect(recordsCss).toContain('connections-section-row');
    expect(recordsCss).toContain('connections-more-menu');
    expect(recordsCss).toContain('connections-record-history');
  });

  it('renders Board-style full width Connections header and contextual creation',()=>{
    expect(page).toContain('connections-workspace connections-directory-layout');
    expect(page).toContain('<WorkspaceHeader title="Records"');
    expect(page).toContain('tabs={<RecordsSectionNav');
    expect(page).toContain('primary={<>');
    expect(page).toContain('onClick={()=>setCompanyCreating(value=>!value)}>+ Company');
    expect(page).toContain('onClick={()=>setPersonCreating(value=>!value)}>+ Person');
    expect(page).toContain('<BoardQuickCreate kind="Deal"');
    expect(page).toContain('salesshop:board-header-create');
    expect(sharedHeader).toContain('ss-workspace-header__tabs');
    expect(sharedHeader).toContain('ss-workspace-header__primary');
    expect(headerCss).toContain('grid-template-columns:minmax(0,1fr) minmax(0,440px) minmax(0,1fr)');
    expect(entry).toContain("import './connections-header-v2.css'");
    expect(entry.indexOf("import './connections-header-v2.css'")).toBeGreaterThan(entry.indexOf("import './design-system/workspace-visual-system-v2.css'"));
  });
  it('moves Connections search into the header and reserves desktop scrollbar lanes',()=>{
    expect(page).toContain('search={<input id="connections-directory-search" type="search"');
    expect(page.match(/id="connections-directory-search"/g)).toHaveLength(1);
    expect(page).not.toContain('className="connections-search"');
    expect(page).toContain('value={query} onChange={event=>setQuery(event.target.value)}');
    expect(page.indexOf('id="connections-directory-search"')).toBeLessThan(page.indexOf('primary={<>'));
    expect(sharedHeader).toContain('ss-workspace-header__search');
    expect(headerCss).toContain('.ss-workspace-header__search');
    expect(gutterCss).toContain('.connections-table-scroll');
    expect(scrollShellCss).toContain('.tasks-workspace');
    expect(scrollShellCss).toContain('.tasks-directory-content');
    expect(gutterCss).toContain('.supplier-directory-table-scroll');
    expect(gutterCss).toContain('.qmb-quote-scroll');
    expect(gutterCss).toContain('scrollbar-gutter:stable');
    expect(entry).toContain("import './workbook-scrollbar-gutters.css'");
  });
  it('retains mobile directory scrolling, accessible tools and settings navigation', () => {
    expect(css).toContain('overflow-x:auto');
    expect(css).toContain('scroll-snap-type:x proximity');
    expect(css).toContain('min-height:44px');
    expect(css).toContain('font-size:16px');
    expect(css).toContain('height:auto');
    expect(css).toContain('.connections-footer');
    expect(readFileSync(new URL('../components/MobileAppChrome.tsx', import.meta.url), 'utf8')).toContain("setView('settings');");
  });
});
