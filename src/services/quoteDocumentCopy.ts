import {isUnitBillingLine} from './quoteUnitBilling';
import type {Quote,QuoteSlabPool} from '../types/quote';

/**
 * Duplicate a document's work into a fresh draft and remap every quote-owned
 * database ID. Normalized quote_sections and quote_lines upsert on
 * (organization_id,id), so reusing source IDs would mutate the original.
 * Catalog material IDs and external rate-book references remain shared.
 */
export function copySalesDocument(source:Quote,shell:Quote):Quote{
  const sections=structuredClone(source.sections);
  const lines=structuredClone(source.lines.filter(line=>!isUnitBillingLine(line)));
  const sectionIds=new Map<string,string>(sections.map(s=>[s.id,crypto.randomUUID()]));
  const sinkIds=new Map<string,string>();
  for(const section of sections){
    const oldId=section.id;
    section.id=sectionIds.get(oldId)!;
    const scope=section.scope;
    if(!scope)continue;
    delete scope.sourcingAward;
    scope.takeoffPieces=scope.takeoffPieces?.map(piece=>({...piece,id:crypto.randomUUID()}));
    scope.takeoffSinks=scope.takeoffSinks?.map(sink=>{
      const id=crypto.randomUUID();
      sinkIds.set(sink.id,id);
      return {...sink,id};
    });
  }
  const lineIds=new Map(lines.map(line=>[line.id,crypto.randomUUID()]));
  for(const line of lines){
    const estimate=line.rateReference?.estimate;
    if(estimate?.sourcing){
      delete estimate.sourcing.selected;
      for(const option of estimate.sourcing.options){
        for(const offer of option.offers)offer.areaIds=offer.areaIds.map(id=>sectionIds.get(id)??id);
      }
    }
    const metadata=estimate?.projectCost;
    if(!metadata)continue;
    if(metadata.baseLineIds)metadata.baseLineIds=metadata.baseLineIds.map(id=>lineIds.get(id)??id);
    const rule=metadata.allocation;
    if(rule?.mode==='sf')rule.areaIds=rule.areaIds.map(id=>sectionIds.get(id)??id);
    if(rule?.mode==='weighted')rule.weights=rule.weights.map(weight=>({
      ...weight,areaId:sectionIds.get(weight.areaId)??weight.areaId,
    }));
  }
  const updatedLines=lines.map(line=>({
    ...line,
    id:lineIds.get(line.id)!,
    sectionId:line.sectionId?(sectionIds.get(line.sectionId)??line.sectionId):undefined,
    quantitySource:line.quantitySource?{
      ...line.quantitySource,
      sectionId:sectionIds.get(line.quantitySource.sectionId)??line.quantitySource.sectionId,
    }:undefined,
    takeoffSinkId:line.takeoffSinkId?(sinkIds.get(line.takeoffSinkId)??line.takeoffSinkId):undefined,
  }));
  const remappedPools:QuoteSlabPool[]|undefined=source.slabPools?.map(pool=>({
    ...structuredClone(pool),id:crypto.randomUUID(),
    sectionIds:pool.sectionIds.map(id=>sectionIds.get(id)).filter((id):id is string=>!!id),
  })).filter(pool=>pool.sectionIds.length>=2);
  for(const section of sections){
    if(!section.scope)continue;
    section.scope.sharedSlabPool=remappedPools?.find(pool=>pool.sectionIds.includes(section.id));
  }
  const copy:Quote={
    ...structuredClone(source),
    ...shell,
    templateId:source.templateId,
    templateOrigin:{sourceQuoteId:source.id,sourceRevision:source.revision,
      sourceTitle:source.title},
    status:'Draft',revision:0,revisionLabel:'',
    quoteNumber:shell.quoteNumber,
    originalQuoteDate:shell.originalQuoteDate,quoteDate:shell.quoteDate,
    ownerUserId:shell.ownerUserId,
    sections,lines:updatedLines,
    slabPools:remappedPools,
    projectMaterials:source.projectMaterials?.map(item=>({...structuredClone(item),id:crypto.randomUUID()})),
    customerColumns:{...source.customerColumns},
    pricingSchedule:source.pricingSchedule?structuredClone(source.pricingSchedule):undefined,
    history:[],
    sentAt:undefined,viewedAt:undefined,signedAt:undefined,archivedAt:undefined,
    parentQuoteId:undefined,changeOrderNumber:undefined,
  };
  return copy;
}
