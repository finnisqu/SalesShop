import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../components/Connections.tsx',import.meta.url),'utf8');

describe('Connections on-demand directory table calculations',()=>{
  it('builds only the currently displayed directory table',()=>{
    for(const [tab,rows] of [
      ['companies','companyRows'],['people','peopleRows'],
      ['deals','projectRows'],['quotes','quoteRows'],
    ]){
      expect(source).toContain("()=>tab==='"+tab+"'?"+rows+".map");
    }
  });
  it('computes quote totals only when the Quotes metadata tab is open',()=>{
    // Native and external quote totals now come from the merged registry.
    // Guard the registry itself as well as the table mapping.
    expect(source).toContain("()=>tab==='quotes'?buildSalesQuoteRegistry(quotes,activities,projects):[]");
    expect(source).toContain('[tab,quotes,activities,projects]');
    expect(source).toContain('mySalesQuoteRegistry(');
    expect(source).toContain("()=>tab==='quotes'?quoteRows.map");
    expect(source).not.toContain('const quoteTotals=useMemo');
    expect(source).toContain("value:q.value===undefined?'':money.format(q.value)");
    expect(source).toContain('sortValues:{value:q.value??0,updated:q.sentDate??q.updatedAt}');
  });
  it('preserves each tab table and explicit company/deal counts',()=>{
    expect(source).toContain('rows={companyTableRows}');
    expect(source).toContain('rows={peopleTableRows}');
    expect(source).toContain('rows={dealTableRows}');
    expect(source).toContain('rows={quoteTableRows}');
    expect(source).toContain('counts.quotesByCompany.get(c.id)');
    expect(source).toContain('counts.quotesByDeal.get(project.id)');
  });
});
