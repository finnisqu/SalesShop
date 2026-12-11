import {quoteLineTotal,quoteTotal,roundCurrency,type Quote,type QuoteSection,type QuoteTakeoffLayout} from '../types/quote';
import {takeoffLayoutBlocks,validLayoutQuantity} from './quoteTakeoffHierarchy';
import {isValidTakeoffPiece,takeoffPieceBillableSplashSf,takeoffPieceSf} from './quoteTakeoffsLite';

export interface MultifamilyTotals {
 units:number;
 measuredSf:number;
 kitchenSinks:number;
 vanitySinks:number;
 selling:number;
}
type LocationTotal=MultifamilyTotals&{name:string};
type FloorTotal=LocationTotal&{layouts:{id:string;label:string;units:number}[]};
const zero=():MultifamilyTotals=>({units:0,measuredSf:0,kitchenSinks:0,vanitySinks:0,selling:0});
function add(target:MultifamilyTotals,source:MultifamilyTotals){
 target.units+=source.units;
 target.measuredSf+=source.measuredSf;
 target.kitchenSinks+=source.kitchenSinks;
 target.vanitySinks+=source.vanitySinks;
 target.selling=roundCurrency(target.selling+source.selling);
}

function followsLayout(count:number,basis:string|undefined,quantity:number){
 return basis!=='per-job'&&Number.isInteger(count)&&count>0&&count%quantity===0;
}

function layoutTotals(quote:Quote,areas:QuoteSection[],layout:QuoteTakeoffLayout){
 const repeated=zero(),fixed=zero();
 repeated.units=layout.quantity;
 let ambiguous=false,sfRoundUpAdjustmentPerUnit=0;
 for(const area of areas){
  const pieces=area.scope?.takeoffPieces??[],sinks=area.scope?.takeoffSinks??[];
  if(!pieces.length)fixed.measuredSf+=area.scope?.countertopSf??0;
  for(const piece of pieces){
   if(piece.excludedFromQuote)continue;
   if(!isValidTakeoffPiece(piece))ambiguous=true;
   const repeat=followsLayout(piece.count,piece.quantityBasis,layout.quantity);
   if(!repeat&&piece.quantityBasis!=='per-job')ambiguous=true;
   (repeat?repeated:fixed).measuredSf+=takeoffPieceSf(piece)+takeoffPieceBillableSplashSf(piece);
  }
  for(const sink of sinks){
   if(sink.excludedFromContract)continue;
   const repeat=followsLayout(sink.count,sink.quantityBasis,layout.quantity);
   if(!repeat&&sink.quantityBasis!=='per-job')ambiguous=true;
   if(sink.category==='kitchen')(repeat?repeated:fixed).kitchenSinks+=sink.count;
   if(sink.category==='vanity')(repeat?repeated:fixed).vanitySinks+=sink.count;
  }
  const includedPieces=pieces.filter(piece=>!piece.excludedFromQuote);
  const repeatGeometry=includedPieces.length>0&&includedPieces.every(piece=>isValidTakeoffPiece(piece)&&followsLayout(piece.count,piece.quantityBasis,layout.quantity));
  for(const line of quote.lines.filter(item=>item.sectionId===area.id)){
   const sink=line.takeoffSinkId?sinks.find(item=>item.id===line.takeoffSinkId):undefined;
   const source=line.quantitySource;
   const repeat=sink?!sink.excludedFromContract&&line.quantity===sink.count&&followsLayout(sink.count,sink.quantityBasis,layout.quantity):
    repeatGeometry&&source?.syncMode==='live'&&source.sectionId===area.id&&
    ['countertopSf','miterInches','miterLf','splashLf'].includes(source.field);
   const followsUnits=repeat&&line.pricingMode==='quantity-rate';
   if(followsUnits&&line.includeInTotal&&source?.field==='countertopSf'&&line.quantity!==undefined&&line.rate!==undefined){
    const perUnit=line.quantity/layout.quantity;
    sfRoundUpAdjustmentPerUnit+=(Math.ceil(perUnit-1e-8)-perUnit)*line.rate;
   }
   const goesTo=followsUnits?repeated:fixed;
   goesTo.selling=roundCurrency(goesTo.selling+quoteLineTotal(line));
  }
 }
 return {repeated,fixed,ambiguous,sfRoundUpAdjustmentPerUnit};
}

/** Sales are allocated in cents by layout occurrence count. Manual and per-job
 * work stays outside the floor allocation so it is never multiplied. */
export function multifamilyRollup(quote:Quote,options:{roundUnitSf?:boolean;roundUnitDollars?:boolean}={}){

 const buildings=new Map<string,{total:LocationTotal;floors:Map<string,FloorTotal>}>();
 const unassigned=zero(),expected=zero();
 const layouts=takeoffLayoutBlocks(quote.sections).flatMap(block=>{
  if(!block.layout)return [];
  const layout=block.layout;
  const {repeated,fixed,ambiguous,sfRoundUpAdjustmentPerUnit}=layoutTotals(quote,block.areas,layout);
  const occurrences=layout.occurrences??[];
  const totalAssigned=occurrences.reduce((total,row)=>total+row.units,0);
  const valid=!block.inconsistent&&(!occurrences.length||(totalAssigned===layout.quantity&&
   new Set(occurrences.map(row=>JSON.stringify([row.building.trim().toLowerCase(),row.floor.trim().toLowerCase()]))).size===occurrences.length&&
   occurrences.every(row=>row.building.trim()&&row.floor.trim()&&validLayoutQuantity(row.units))));
  add(expected,repeated);add(expected,fixed);add(unassigned,fixed);
  if(!valid||!occurrences.length)add(unassigned,repeated);
  else{
   let cumulativeUnits=0,priorSelling=0;
   for(const row of occurrences){
    cumulativeUnits+=row.units;
    const proportion=row.units/layout.quantity;
    const sellingThrough=roundCurrency(repeated.selling*cumulativeUnits/layout.quantity);
    const values={units:row.units,measuredSf:repeated.measuredSf*proportion,kitchenSinks:repeated.kitchenSinks/layout.quantity*row.units,
     vanitySinks:repeated.vanitySinks/layout.quantity*row.units,selling:roundCurrency(sellingThrough-priorSelling)};
    priorSelling=sellingThrough;
    const buildingKey=row.building.trim().toLowerCase(),floorKey=row.floor.trim().toLowerCase();
    let building=buildings.get(buildingKey);
    if(!building){
     building={total:{name:row.building.trim(),...zero()},floors:new Map()};
     buildings.set(buildingKey,building);
    }
    let floor=building.floors.get(floorKey);
    if(!floor){floor={name:row.floor.trim(),layouts:[],...zero()};building.floors.set(floorKey,floor);}
    floor.layouts.push({id:layout.id,label:layout.variant?layout.name+' · '+layout.variant:layout.name,units:row.units});
    add(floor,values);add(building.total,values);
   }
  }
  const sfAdjustment=options.roundUnitSf?sfRoundUpAdjustmentPerUnit*layout.quantity:0;
  const exactRepeatSelling=repeated.selling+sfAdjustment;
  const baseUnitSelling=exactRepeatSelling/layout.quantity;
  const sellingPerUnit=options.roundUnitDollars?Math.ceil(baseUnitSelling-1e-8):roundCurrency(baseUnitSelling);
  return [{id:layout.id,name:layout.name,variant:layout.variant,valid,ambiguous,units:layout.quantity,
   placedUnits:valid?totalAssigned:0,measuredSfPerUnit:repeated.measuredSf/layout.quantity,
   // The displayed average is rounded to cents. Do not multiply the display
   // value back out unless the estimator explicitly chose rounding per unit.
   sellingPerUnit,unitRoundedSelling:roundCurrency(
    (options.roundUnitDollars?sellingPerUnit*layout.quantity:exactRepeatSelling)+fixed.selling),
   fixedSelling:fixed.selling}];
 });
 const currentQuoteTotal=quoteTotal(quote);
 const outsideLayoutSelling=roundCurrency(currentQuoteTotal-expected.selling);
 const unitRoundedQuoteTotal=roundCurrency(layouts.reduce((sum,layout)=>sum+layout.unitRoundedSelling,0)+outsideLayoutSelling);
 return {layouts,layoutTotals:expected,unassigned,outsideLayoutSelling,currentQuoteTotal,
  unitRoundedQuoteTotal,previewDifference:roundCurrency(unitRoundedQuoteTotal-currentQuoteTotal),
  buildings:[...buildings.values()].map(({total,floors})=>({...total,floors:[...floors.values()]}))};
}
