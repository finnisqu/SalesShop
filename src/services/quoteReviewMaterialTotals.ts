import {roundCurrency,type Quote,type QuoteSection} from '../types/quote';
import {materialBuyingEvidence} from './materialBuyingEvidence';
import {measuredAreaCostSf,projectAreaCost} from './quoteAreaCost';
import {effectiveQuoteSlabEstimates,slabPoolMaterialKey} from './quoteSharedSlabs';

export interface ReviewMaterialTotal {
 key:string;
 label:string;
 detail:string;
 measuredSf:number;
 areas:number;
 knownSlabs:number;
 missingSlabAreas:number;
 nonSlabAreas:number;
 halfSlab:boolean;
 knownBuyingCost:number;missingBuyingAreas:number;priceDates:string[];undatedAreas:number;
 issue:'unassigned'|'invalid-pool'|'missing-count'|null;
}
const positive=(n:number|undefined):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function identity(section:QuoteSection){
 const scope=section.scope,ref=scope?.takeoffMaterialReference,snapshot=ref?.snapshot;
 const award=scope?.sourcingAward;
 if(award)return {key:'bid:'+award.offerId,label:award.supplier,
  detail:award.reference,halfSlab:false,nonSlab:award.purchaseUnits===undefined};
 const catalog=slabPoolMaterialKey(section);
 const name=snapshot?.materialName?.trim()||scope?.takeoffMaterial?.trim()||ref?.customMaterialName?.trim();
 const format=snapshot?.formatKind?.trim().toLowerCase();
 const halfSlab=format==='half-slab';
 const dimensions=positive(snapshot?.lengthIn)&&positive(snapshot?.widthIn)
  ?snapshot.lengthIn+' × '+snapshot.widthIn+' in':undefined;
 const detail=[snapshot?.variantLabel||[snapshot?.thickness,snapshot?.finish].filter(Boolean).join(' · '),
  snapshot?.purchaseOptionLabel,snapshot?.formatName,dimensions,snapshot?.brand,snapshot?.supplier]
  .filter((value):value is string=>!!value).filter((value,index,all)=>all.indexOf(value)===index).join(' · ');
 return {
  key:catalog?'catalog:'+catalog:name?'manual:'+JSON.stringify([name.replace(/\s+/g,' ').toLowerCase(),format??'']):'unassigned',
  label:name||(catalog?'Catalog material':'No material selected'),
  detail:catalog?detail:name?'Custom label · purchases estimated separately':'',
  halfSlab,nonSlab:!!format&&format!=='slab'&&!halfSlab,
 };
}

/** Physical quantities, not multiplier selling units. Reuse the authoritative
 * pool estimate per compatible purchase and count independent areas separately.
 * Unknowns are carried through rather than silently treated as zero. */
export function quoteReviewMaterialTotals(quote:Quote):ReviewMaterialTotal[]{
 const pools=effectiveQuoteSlabEstimates(quote);
 const poolByArea=new Map(pools.flatMap(pool=>pool.pool.sectionIds.map(id=>[id,pool] as const)));
 const invalidAreaIds=new Set(pools.filter(pool=>!pool.valid).flatMap(pool=>pool.pool.sectionIds));
 const countedPools=new Set<string>();
 const groups=new Map<string,ReviewMaterialTotal>();
 for(const section of quote.sections){
  const sf=measuredAreaCostSf(section);
  if(!positive(sf))continue;
  const {key,label,detail,nonSlab,halfSlab}=identity(section);
  const row:ReviewMaterialTotal=groups.get(key)??{key,label,detail,measuredSf:0,areas:0,
   knownSlabs:0,missingSlabAreas:0,nonSlabAreas:0,halfSlab,issue:null,
   knownBuyingCost:0,missingBuyingAreas:0,priceDates:[],undatedAreas:0};
  groups.set(key,row);
  row.measuredSf+=sf;row.areas++;
  const evidence=materialBuyingEvidence(section.scope?.takeoffMaterialReference);
  const priceDate=section.scope?.sourcingAward?.priceDate??evidence.effectiveDate;
  if(priceDate){if(!row.priceDates.includes(priceDate))row.priceDates.push(priceDate);}
  else row.undatedAreas++;
  const projection=projectAreaCost(quote,section);
  if(invalidAreaIds.has(section.id)||projection.materialCost===undefined)row.missingBuyingAreas++;
  else row.knownBuyingCost=roundCurrency(row.knownBuyingCost+projection.materialCost);
  if(nonSlab){row.nonSlabAreas++;continue;}
  if(key==='unassigned'){row.missingSlabAreas++;row.issue='unassigned';continue;}
  if(invalidAreaIds.has(section.id)){row.missingSlabAreas++;row.issue='invalid-pool';continue;}
  const pool=poolByArea.get(section.id);
  if(pool?.valid&&positive(pool.slabCount)){
   if(!countedPools.has(pool.pool.id)){row.knownSlabs+=pool.slabCount;countedPools.add(pool.pool.id);}
   continue;
  }
  const count=projection.purchaseSlabs;
  if(positive(count))row.knownSlabs+=count;
  else{row.missingSlabAreas++;row.issue??='missing-count';}
 }
 for(const row of groups.values())row.priceDates.sort();
 return [...groups.values()].sort((a,b)=>Number(a.key==='unassigned')-Number(b.key==='unassigned')
  ||a.label.localeCompare(b.label,undefined,{numeric:true})||a.detail.localeCompare(b.detail));
}
