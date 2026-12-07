import type {Quote,QuoteSection} from '../types/quote';
import {isGeneralTakeoffSection} from './quoteCustomerPresentation';
import {measuredAreaCostSf} from './quoteAreaCost';

export const BASELINE_PRODUCTION_RATES={shop:14.5,install:5} as const;
export const MAX_PRODUCTION_RATE=10000;
export type ProductionBaselineRates={shop:number;install:number};
const present=(v:number|undefined)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
export const validBaselineRate=(n:number)=>Number.isFinite(n)&&n>=0&&n<=MAX_PRODUCTION_RATE;

/** Preview/persistence use the same transformation. Keep existing rates
 * (including explicit zero) and totals; never calculate missing material,
 * sink, specialty, or unmeasured production costs from these assumptions. */
export function planQuoteProductionBaseline(quote:Quote,rates:ProductionBaselineRates){
 if(quote.documentType==='pricing-schedule'||!validBaselineRate(rates.shop)||!validBaselineRate(rates.install))return null;
 let areaCount=0,shopCount=0,installCount=0;
 const sections=quote.sections.map((section):QuoteSection=>{
  if(isGeneralTakeoffSection(section)||!(measuredAreaCostSf(section)>0))return section;
  const scope=section.scope;
  const shop=!present(scope?.shopCostOverride)&&!present(scope?.shopCostRateSf);
  const install=!present(scope?.installCostOverride)&&!present(scope?.installCostRateSf);
  if(!shop&&!install)return section;
  areaCount++;if(shop)shopCount++;if(install)installCount++;
  return {...section,scope:{...scope,...(shop?{shopCostRateSf:rates.shop}:{}),
   ...(install?{installCostRateSf:rates.install}:{})}};
 });
 return {quote:areaCount?{...quote,sections}:quote,areaCount,shopCount,installCount};
}
