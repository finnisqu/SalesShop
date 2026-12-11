import type {Quote,QuoteLine,QuoteSourcingState} from '../types/quote';

export function sourcingStateLine(quote:Quote){
 return quote.lines.find(line=>line.rateReference?.estimate?.sourcing);
}

export function sourcingState(quote:Quote):QuoteSourcingState|undefined{
 return sourcingStateLine(quote)?.rateReference?.estimate?.sourcing;
}

/** Purchasing geometry only: selling prices and notes do not invalidate a supplier award. */
export function sourcingGeometryKey(quote:Quote){
 return JSON.stringify(quote.sections.filter(area=>{
  const pieces=area.scope?.takeoffPieces;
  return pieces?.some(piece=>!piece.excludedFromQuote)||
   !pieces?.length&&!!area.scope?.countertopSf;
 }).map(area=>[area.id,area.scope?.takeoffLayout?.quantity,
  area.scope?.takeoffPieces?.length?area.scope.takeoffPieces.filter(piece=>!piece.excludedFromQuote)
   .map(piece=>[piece.id,piece.lengthIn,piece.widthIn,piece.count,
    !!piece.backsplash,!!piece.leftSplash,!!piece.rightSplash,piece.splashHeightIn,
    (['back','left','right'] as const).map(edge=>piece.splashEdgeHeightsIn?.[edge]),
    !!piece.excludeSplashFromQuote,(['back','left','right'] as const).map(edge=>!!piece.excludedSplashEdges?.[edge]),
    piece.cadSeams?[piece.cadSeams.sourceLengthIn,piece.cadSeams.sourceWidthIn,
     piece.cadSeams.seams.map(seam=>[seam.axis,seam.kind,seam.offsetIn])]:undefined]).sort(([a],[b])=>String(a).localeCompare(String(b))):
   area.scope?.countertopSf]).sort(([a],[b])=>String(a).localeCompare(String(b))));
}

export function sourcingNeedsRefresh(quote:Quote){
 const selected=sourcingState(quote)?.selected;
 if(!selected)return false;
 if(selected.geometryKey!==sourcingGeometryKey(quote))return true;
 const awards=quote.sections.filter(area=>area.scope?.sourcingAward);
 const expected=new Map(selected.option.offers.flatMap(offer=>offer.areaIds.map(id=>[id,offer.id] as const)));
 return awards.length!==expected.size||awards.some(area=>expected.get(area.id)!==area.scope?.sourcingAward?.offerId);
}

/** The applied supplier's landed costs replace the previous private project freight and tariffs. */
export function sourcingReplacesProjectCost(quote:Quote,line:QuoteLine){
 const category=line.rateReference?.estimate?.projectCost?.category??line.costCategory;
 return (category==='freight'||category==='tariff')&&!!sourcingState(quote)?.selected;
}


export function withoutReplacedSourcingCost(line:QuoteLine):QuoteLine{
 // A billed freight or tariff line keeps its selling amount. The supplier
 // award owns its replacement private cost, allocated to the measured Areas.
 return line.internalOnlyCost?{...line,includeInTotal:false}:{...line,internalCost:0};
}
