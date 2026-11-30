import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {readFileSync} from 'node:fs';
import { RecordPageLayout, RecordCard, RecordProperty, recordJumpScrollBehavior } from './RecordPageLayout';

describe('Connections record layout parity', () => {
  for (const [entityType, collection, display] of [
    ['company', 'Companies', 'company'],
    ['person', 'People', 'person'],
    ['project', 'Deals', 'Deal'],
  ] as const) {
    it('renders a single Back action and all three accessible mobile jump destinations for ' + display, () => {
      const html = renderToStaticMarkup(
        <RecordPageLayout entityType={entityType} title="Sample record" onBack={() => {}}
          left={<RecordCard title="About"><RecordProperty label="Name">Sample record</RecordProperty></RecordCard>}
          center={<RecordCard title="Work"><p>Linked records</p></RecordCard>}
          right={<RecordCard title="Related"><p>Relations</p></RecordCard>} />
      );
      expect(html).toContain('aria-label="' + display + ' record"');
      expect(html).toContain('aria-current="page"');
      expect(html).toContain('>' + collection + '</span>');
      expect(html).toContain('aria-label="Jump to record section"');
      expect(html).toContain('>Details</button>');
      expect(html).toContain('>Records</button>');
      expect(html).toContain('>Related</button>');
      expect(html).toContain('aria-label="Record details"');
      expect(html).toContain('aria-label="Linked records"');
      expect(html).toContain('aria-label="Related records"');
      // Each jump destination can receive programmatic keyboard focus.
      expect((html.match(/tabindex="-1"/gi)??[])).toHaveLength(3);
      expect((html.match(/← Records/g) ?? [])).toHaveLength(1);
      expect(html).not.toContain('Sales dashboard');
    });
  }


  it('places company context above a shared inline identity and action row', () => {
    const html = renderToStaticMarkup(<RecordPageLayout entityType="person"
      title="Sample person" companyName="Example company"
      headerShortcuts={<><a href="mailto:test@example.com">Email</a><a href="tel:5551234">Call</a></>}
      actions={<><button>More</button><button>Log Activity</button><button>+ New</button></>}
      onBack={() => {}} left={null} center={null} right={null} />);
    const header=html.slice(html.indexOf('<header class="connections-record-header">'),html.indexOf('</header>'));
    expect(header).toContain('<p class="connections-record-company">Example company</p><div class="connections-record-title-row">');
    expect(header).toContain('<h1>Sample person</h1><div class="ss-record-header-shortcuts">');
    expect(header).toContain('</div></div><div class="connections-record-actions ss-record-page-actions">');
    expect(header).toContain('<button>More</button><button>Log Activity</button><button>+ New</button>');
    expect(header).not.toContain('connections-record-type');
  });
  it('omits a generic eyebrow when a record has no associated company', () => {
    const html=renderToStaticMarkup(<RecordPageLayout entityType="person" title="Independent contact"
      onBack={()=>{}} left={null} center={null} right={null}/>);
    expect(html).not.toContain('connections-record-company');
    expect(html).not.toContain('connections-record-type');
    expect(html).toContain('aria-label="person record"');
  });
  it('keeps Person activity association and permission guard in the labeled action slot',()=>{
    const person=readFileSync(new URL('./PersonRecordPage.tsx',import.meta.url),'utf8');
    const shortcuts=person.slice(person.indexOf('headerShortcuts={'),person.indexOf('actions={<>'));
    expect(shortcuts).toContain('kind="email"');
    expect(shortcuts).toContain('kind="call"');
    expect(shortcuts).toContain('kind="text"');
    expect(shortcuts).not.toContain('kind="activity"');
    const actions=person.slice(person.indexOf('actions={<>'),person.indexOf('left={<>'));
    expect(actions).toContain('canEditRecord&&<button');
    expect(actions).toContain("type:'contact',id:person.id");
    expect(actions.indexOf('<RecordActionsMenu')).toBeLessThan(actions.indexOf('>Log Activity</button>'));
    expect(actions.indexOf('>Log Activity</button>')).toBeLessThan(actions.indexOf('<QuickCreate'));
  });

  it('moves keyboard focus with the three mobile section jumps',()=>{
    const layout=readFileSync(new URL('./RecordPageLayout.tsx',import.meta.url),'utf8');
    expect(layout).toContain('element.focus({ preventScroll: true })');
    expect(layout).toContain("behavior: recordJumpScrollBehavior(reducedMotion)");
    expect(layout).toContain("window.matchMedia?.('(prefers-reduced-motion: reduce)')");
    expect(layout).toContain("area === 'details'");
    expect(layout).toContain("area === 'records'");
  });
  it('honors reduced-motion accessibility preferences for Record jumps',()=>{
    expect(recordJumpScrollBehavior(false)).toBe('smooth');
    expect(recordJumpScrollBehavior(true)).toBe('auto');
  });

  it('accepts explicit Deal breadcrumb labels without changing stored entity types', () => {
    const html = renderToStaticMarkup(<RecordPageLayout
      entityType="project" recordTypeLabel="Deal" collectionLabel="Deals" title="School Renovation"
      onBack={() => {}} left={null} center={null} right={null}/>);
    expect(html).toContain('data-record-type="project"');
    expect(html).toContain('aria-label="Deal record"');
    expect(html).toContain('School Renovation');
  });
});
