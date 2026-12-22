import type {QuoteLine,QuoteSection} from '../types/quote';
import {applyAreaScopeQuantity} from './quoteAreaScope';

export const DEFAULT_UPGRADED_EDGE_SELL_RATE=6;
export const UPGRADED_EDGE_CHOICES=[
 ['upgradeFront','Front'],['upgradeBack','Back'],['upgradeLeft','Left'],['upgradeRight','Right'],
] as const;

/** A regular specialty selling line, with an optional live LF source.
 * Manual Areas can enter LF directly; no assumed fabrication cost. */
export function upgradedEdgeChargePatch(section?:QuoteSection|null,at=new Date().toISOString()):Partial<Omit<QuoteLine,'id'>> {
 const pieces=section?.scope?.takeoffPieces;
 const linked=section&&Array.isArray(pieces)
  ?applyAreaScopeQuantity(section,'upgradedEdgeLf',at)
  :undefined;
 return {sectionId:section?.id,description:'Upgraded edge profile',pricingMode:'quantity-rate',
  costCategory:'specialty',unitLabel:'LF',rate:DEFAULT_UPGRADED_EDGE_SELL_RATE,amount:undefined,
  quantity:undefined,...linked};
}

export function hasLinkedUpgradedEdgeCharge(lines:QuoteLine[],sectionId:string):boolean {
 return lines.some(line=>line.sectionId===sectionId&&line.quantitySource?.field==='upgradedEdgeLf'
  &&line.quantitySource.syncMode==='live');
}
