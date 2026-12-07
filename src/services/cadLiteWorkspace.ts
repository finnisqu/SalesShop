export const CAD_LITE_DEV_URL='https://cadlitedev.salesshop.work/';
const CAD_LITE_DEV_ORIGIN=new URL(CAD_LITE_DEV_URL).origin;
const SALES_SHOP_SUBDOMAIN=/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+salesshop\.work$/;

/** Both deployments must explicitly agree on an exact same-site HTTPS parent.
 * Local, workers.dev, malformed, and default builds stay launch-only. */
export function cadLiteEmbedAllowed(configuredOrigin:string|undefined,currentOrigin:string):boolean{
  if(!configuredOrigin||configuredOrigin!==currentOrigin||currentOrigin===CAD_LITE_DEV_ORIGIN)return false;
  try{
    const origin=new URL(currentOrigin);
    return origin.protocol==='https:'&&origin.origin===currentOrigin&&!origin.port&&
      SALES_SHOP_SUBDOMAIN.test(origin.hostname);
  }catch{return false;}
}
