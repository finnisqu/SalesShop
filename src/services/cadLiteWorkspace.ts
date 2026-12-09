export const CAD_LITE_MAIN_URL='https://cad.salesshop.work/';
export const CAD_LITE_DEV_URL='https://cadlitedev.salesshop.work/';
export const SALES_SHOP_MAIN_ORIGIN='https://app.salesshop.work';
export const SALES_SHOP_STAGING_ORIGIN='https://sales-staging.salesshop.work';

export function cadLiteWorkspaceTarget(parentOrigin:string) {
  const dev=parentOrigin===SALES_SHOP_STAGING_ORIGIN;
  const url=dev?CAD_LITE_DEV_URL:CAD_LITE_MAIN_URL;
  return {url,origin:new URL(url).origin,label:dev?'CAD Lite Dev':'CAD Lite'};
}

/** The configured parent on the exact matching SalesShop host must opt in. */
export function cadLiteEmbedAllowed(configuredOrigin:string|undefined,currentOrigin:string):boolean{
  return configuredOrigin===currentOrigin &&
    (currentOrigin===SALES_SHOP_MAIN_ORIGIN||currentOrigin===SALES_SHOP_STAGING_ORIGIN);
}
