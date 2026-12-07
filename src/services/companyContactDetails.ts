/** A main line often includes a PBX extension. Preserve the entered display
 * text but do not accidentally concatenate the extension to the dial number. */
export function companyTelephoneHref(raw?:string):string|undefined{
 const value=raw?.trim();
 if(!value)return;
 const suffix=value.match(/\s*(?:ext\.?|extension|x|;ext=|#)\s*(\d+)\s*$/i);
 const base=(suffix?value.slice(0,suffix.index):value).trim();
 if(!/^\+?[\d\s().-]+$/.test(base)||!/[0-9]/.test(base))return;
 return 'tel:'+base.replace(/[^0-9+]/g,'')+(suffix?';ext='+suffix[1]:'');
}
