import {DEAL_PIPELINES,normalizeDealPipeline,type DealPipeline} from '../types/crm';
import type {EditableCompanyRelationship} from '../services/companyRelationship';
import '../activity-related-create.css';

export type RecordCreateDetails={
 dueDate:string;pipeline:DealPipeline|'';nextAction:string;
 title:string;email:string;phone:string;relationship:EditableCompanyRelationship|'';alias:string;
};
export const emptyRecordCreateDetails:RecordCreateDetails={
 dueDate:'',pipeline:'',nextAction:'',title:'',email:'',phone:'',relationship:'',alias:'',
};

/** The same optional CRM fields in Quick Create and Log Activity. */
export function RecordCreateDetailsFields({id,kind,value,onChange,disabled,allowUnclassified=false}:{
 id:string;kind:'deal'|'person'|'company';value:RecordCreateDetails;
 onChange:(value:RecordCreateDetails)=>void;disabled:boolean;allowUnclassified?:boolean;
}){
 return <div className="activity-related-details" id={id} role="group"
       aria-label={'Optional '+kind+' details'}>
      {kind==='deal'&&<>
       <label>Bid due date<input type="date" value={value.dueDate} disabled={disabled}
        onChange={e=>onChange({...value,dueDate:e.target.value})}/></label>
       <label>Pipeline<select value={value.pipeline} disabled={disabled}
        onChange={e=>onChange({...value,pipeline:normalizeDealPipeline(e.target.value)??''})}>
        <option value="">Unassigned</option>
        {DEAL_PIPELINES.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}
       </select></label>
       <label className="activity-related-details-wide">Next action<input value={value.nextAction} maxLength={240}
        placeholder="e.g. Send pricing to Aaron" disabled={disabled} onChange={e=>onChange({...value,nextAction:e.target.value})}/></label>
       <small className="activity-related-details-wide">Setting a bid due date uses the Deal’s usual submission reminder.</small>
      </>}
      {kind==='person'&&<>
       <label className="activity-related-details-wide">Title / role<input value={value.title} maxLength={120}
        disabled={disabled} onChange={e=>onChange({...value,title:e.target.value})}/></label>
       <label>Email<input type="email" value={value.email} maxLength={254} disabled={disabled}
        onChange={e=>onChange({...value,email:e.target.value})}/></label>
       <label>Phone<input type="tel" value={value.phone} maxLength={60} disabled={disabled}
        onChange={e=>onChange({...value,phone:e.target.value})}/></label>
      </>}
      {kind==='company'&&<>
       <label>Relationship<select value={value.relationship} disabled={disabled}
        onChange={e=>onChange({...value,relationship:e.target.value as RecordCreateDetails['relationship']})}>
        {allowUnclassified&&<option value="">Unclassified</option>}
        <option value="prospect">Prospect</option><option value="customer">Customer</option>
        <option value="partner">Partner / other</option>
       </select></label>
       <label>Alternate name<input value={value.alias} maxLength={180} disabled={disabled}
        onChange={e=>onChange({...value,alias:e.target.value})}/></label>
      </>}
     </div>;
}
