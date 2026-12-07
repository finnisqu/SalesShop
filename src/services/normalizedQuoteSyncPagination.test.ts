import {beforeEach,describe,expect,it,vi} from 'vitest';
import {loadNormalizedQuotes,syncNormalizedQuotes} from './normalizedQuoteSync';
import {appendCadHierarchy} from './quoteTakeoffHierarchy';
import {previewCadLiteTakeoffs} from './cadLiteTakeoffImport';

type Row=Record<string,unknown>;
const fixture=vi.hoisted(()=>({
  rows:{
    quotes:[] as Row[],quote_sections:[] as Row[],
    quote_lines:[] as Row[],quote_revisions:[] as Row[],
  },
  actor:null as string|null,
  writes:[] as Array<{table:string;rows:Row[]}>,
  ranges:[] as Array<{table:string;start:number;end:number}>,
  sorts:[] as Array<{table:string;columns:string[]}>,
}));

vi.mock('../store/authStore',()=>({useAuthStore:{getState:()=>({mode:fixture.actor?'cloud':'local',organizationId:'shop',user:fixture.actor?{id:fixture.actor}:null})}}));
vi.mock('../lib/supabase',()=>({
  supabaseConfigured:false,
  supabase:{
    from(table:keyof typeof fixture.rows){
      return {
        select(_columns:string){
          const sorts:string[]=[];
          const q={
            eq(_key:string,_value:string){return q;},
            order(column:string){sorts.push(column);return q;},
            async range(start:number,end:number){
              fixture.ranges.push({table,start,end});
              fixture.sorts.push({table,columns:sorts.slice()});
              return {data:fixture.rows[table].slice(start,end+1),error:null};
            },
          };
          return q;
        },
        async upsert(rows:Row[]){
          const cloned=JSON.parse(JSON.stringify(rows)) as Row[];
          fixture.writes.push({table,rows:cloned});
          for(const row of cloned){
            const index=fixture.rows[table].findIndex(existing=>existing.id===row.id);
            if(index>=0)fixture.rows[table][index]=row;
            else fixture.rows[table].push(row);
          }
          return {error:null};
        },
      };
    },
  },
}));

const baseQuote=(id:string):Row=>({
  id,quote_number:'DRAFT-'+id,document_type:'quote',
  original_quote_date:'2026-11-05',quote_date:'2026-11-05',
  revision:0,status:'Draft',title:id,customer_line_amount:true,
  created_at:'2026-11-05T10:00:00Z',updated_at:'2026-11-05T10:00:00Z',
});
beforeEach(()=>{
  fixture.ranges.length=0;fixture.sorts.length=0;fixture.writes.length=0;fixture.actor=null;
  for(const key of Object.keys(fixture.rows) as Array<keyof typeof fixture.rows>)
    fixture.rows[key]=[];
});

describe('normalized Quote cloud pagination',()=>{
  it('recovers every Area, line and historic revision beyond the 1,000-row API cap',async()=>{
    fixture.rows.quotes=[baseQuote('quote-a')];
    fixture.rows.quote_sections=Array.from({length:1051},(_,n)=>({
      id:'section-'+n,quote_id:'quote-a',title:'Area '+n,
      customer_visible:true,sort_order:n,
    }));
    fixture.rows.quote_lines=Array.from({length:1103},(_,n)=>({
      id:'line-'+n,quote_id:'quote-a',section_id:'section-0',
      kind:'item',description:'Work '+n,pricing_mode:'direct',
      amount:30,include_in_total:true,customer_visible:true,sort_order:n,
    }));
    fixture.rows.quote_revisions=Array.from({length:1004},(_,n)=>({
      quote_id:'quote-a',revision:n,
      snapshot:{revision:n,lines:[],sections:[]},
    }));
    const document=await loadNormalizedQuotes('shop');
    const quote=document?.quotes[0];
    expect(document?.activeQuoteId).toBe('quote-a');
    expect(quote?.sections).toHaveLength(1051);
    expect(quote?.lines).toHaveLength(1103);
    expect(quote?.history).toHaveLength(1004);
    for(const table of ['quote_sections','quote_lines','quote_revisions']){
      expect(fixture.ranges.filter(call=>call.table===table).map(({start,end})=>[start,end]))
        .toEqual([[0,499],[500,999],[1000,1499]]);
    }
    expect(fixture.sorts.find(x=>x.table==='quote_revisions')?.columns)
      .toEqual(['revision','quote_id']);
  });

  it('checks all existing server quotes before synchronizing an organization',async()=>{
    fixture.rows.quotes=Array.from({length:1101},(_,n)=>baseQuote('quote-'+n));
    await syncNormalizedQuotes('shop',{schemaVersion:2,quotes:[],activeQuoteId:null});
    const ranges=fixture.ranges.filter(call=>call.table==='quotes');
    expect(ranges.map(({start,end})=>[start,end]))
      .toEqual([[0,499],[500,999],[1000,1499]]);
    expect(fixture.sorts.filter(x=>x.table==='quotes').every(
      x=>x.columns.length===1&&x.columns[0]==='id')).toBe(true);
  });

  it('returns a valid empty workspace without manufacturing a quote',async()=>{
    expect(await loadNormalizedQuotes('shop')).toBeNull();
    expect(fixture.ranges.filter(call=>call.table==='quotes')).toHaveLength(1);
  });
});

describe('CAD hierarchy in existing private quote scope JSON',()=>{
 it('round-trips layout and group metadata through normalized storage and never uploads another owner’s quote',async()=>{
  fixture.actor='alice';
  fixture.rows.quotes=[{...baseQuote('quote-a'),owner_user_id:'alice'}];
  const doc=(await loadNormalizedQuotes('shop'))!;
  const preview=previewCadLiteTakeoffs(JSON.stringify({
   project:{name:'Test'},ui:{},layouts:[{id:'l',name:'A1',quantity:48,
    areas:[{id:'k',name:'Kitchen'},{id:'b',name:'Bath'}],pieces:[
     {id:'p',name:'Top',areaId:'k',pieceGroupId:'g',pieceGroupName:'Main',w:60,h:24},
     {id:'q',name:'Vanity',areaId:'b',w:60,h:24},
    ]}],
  }));
  const cadSeams={sourceLengthIn:60,sourceWidthIn:24,seams:[{kind:'cut' as const,axis:'length' as const,offsetIn:30.125}]};
  preview.groups[0].rows[0].cadSeams=cadSeams;
  // The store stamps each successful commercial mutation with a newer updatedAt.
  const imported={...appendCadHierarchy(doc.quotes[0],preview.groups,false)!.quote,updatedAt:'2026-11-05T10:01:00Z'};
  await syncNormalizedQuotes('shop',{...doc,quotes:[imported,{...imported,id:'foreign',ownerUserId:'bob'}]});
  const sections=fixture.writes.find(w=>w.table==='quote_sections')?.rows??[];
  expect(sections).toHaveLength(2);
  expect(sections.every(s=>s.quote_id==='quote-a'&&s.organization_id==='shop')).toBe(true);
  const restored=(await loadNormalizedQuotes('shop'))!.quotes[0];
  expect(restored.sections.map(s=>s.scope)).toEqual(imported.sections.map(s=>s.scope));
  expect(restored.sections[0].scope?.takeoffLayout?.quantity).toBe(48);
  expect(restored.sections[0].scope?.takeoffPieces?.[0].takeoffGroup?.name).toBe('Main');
  expect(restored.sections[0].scope?.takeoffPieces?.[0].cadSeams).toEqual(cadSeams);
 });
});
