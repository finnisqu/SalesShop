import {describe,expect,it} from 'vitest';
import {CAD_LITE_DEV_URL,cadLiteEmbedAllowed} from './cadLiteWorkspace';
import {parseSalesShopRoute,salesShopRoutePath} from './appRoutes';

describe('CAD Lite workspace',()=>{
  it('round-trips a top-level /cad-lite URL, not a Tools or quote view',()=>{
    expect(parseSalesShopRoute('/cad-lite')).toEqual({view:'cad-lite'});
    expect(parseSalesShopRoute('/cad-lite/')).toEqual({view:'cad-lite'});
    expect(salesShopRoutePath({
      view:'cad-lite',catalogSection:'materials',focusedProjectId:null,
      focusedCompanyId:null,focusedContactId:null,focusedQuoteId:'preserved-draft',
    })).toBe('/cad-lite');
  });
  it('opts iframe access in only for one exact same-site HTTPS parent and keeps CAD origin fixed',()=>{
    const parent='https://sales-staging.salesshop.work';
    expect(CAD_LITE_DEV_URL).toBe('https://cadlitedev.salesshop.work/');
    expect(cadLiteEmbedAllowed(parent,parent)).toBe(true);
    expect(cadLiteEmbedAllowed(undefined,parent)).toBe(false);
    expect(cadLiteEmbedAllowed(parent,'https://app.salesshop.work')).toBe(false);
    for(const rejected of [
      CAD_LITE_DEV_URL.slice(0,-1),'http://sales-staging.salesshop.work','https://sales-staging.salesshop.work:444',
      'https://salesshop.work','https://sales-staging.salesshop.work/', 'https://sales-staging.salesshop.work/cad-lite',
      'https://salesshop.work.example.org','https://not-salesshop.work','https://staging.workers.dev',
      'https://user@sales-staging.salesshop.work','https://127.0.0.1','not an origin',
    ]) expect(cadLiteEmbedAllowed(rejected,rejected)).toBe(false);
  });
});
