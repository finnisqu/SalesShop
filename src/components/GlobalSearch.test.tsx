import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => {
  const scan = vi.fn(() => { throw new Error('Inactive search scanned records'); });
  // Track a traversal rather than reading any real customer data.
  const records = Object.assign([], { map: scan });
  return { scan, records, hydrate: vi.fn(), navigate: vi.fn() };
});
vi.mock('../store/crmStore', () => ({
  useCrmStore: (select: (state: object) => unknown) => select({
    projects: fixture.records, companies: fixture.records, contacts: fixture.records,
  }),
}));
vi.mock('../store/notebookStore', () => ({
  useNotebookStore: (select: (state: object) => unknown) => select({ entries: fixture.records }),
}));
vi.mock('../store/quoteStore', () => ({
  useQuoteStore: (select: (state: object) => unknown) => select({ quotes: fixture.records, hydrate: fixture.hydrate, createQuote: fixture.navigate }),
}));
vi.mock('../store/navigationStore', () => ({
  useNavigationStore: (select: (state: object) => unknown) => select({
    openProject: fixture.navigate, openCompany: fixture.navigate, openPerson: fixture.navigate,
    openQuote: fixture.navigate, openNotebookPage: fixture.navigate,
  }),
}));
import { GlobalSearch } from './GlobalSearch';

describe('Global Search idle performance', () => {
  it('renders the launcher without traversing any record collection', () => {
    const html = renderToStaticMarkup(<GlobalSearch/>);
    expect(html).toContain('aria-label="Search SalesShop"');
    expect(fixture.scan).not.toHaveBeenCalled();
  });
  it('gates the index on open and nonblank query, not each keystroke', () => {
    const source = readFileSync(new URL('./GlobalSearch.tsx', import.meta.url), 'utf8');
    expect(source).toContain('const shouldIndex = open && query.trim().length > 0;');
    expect(source).toMatch(/const allResults = useMemo<SearchResult\[\]>\(\(\) => \{\s*if \(!shouldIndex\) return \[\];/);
    const index = source.slice(source.indexOf('const allResults'), source.indexOf('const results'));
    expect(index).toMatch(/openNotebookPage, shouldIndex\]\);/);
    expect(index.match(/plainText\(entry.contentHtml\)/g)).toHaveLength(1);
  });
});
