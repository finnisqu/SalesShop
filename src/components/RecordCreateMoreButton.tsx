import {Button} from '../design-system/components/Button';
import {preserveTextFocusOnPointerDown} from '../lib/preserveTextFocus';

/** Optional record details sit above the action row in each creation surface. */
export function RecordCreateMoreButton({className,expanded,detailsId,disabled,onToggle}:{
 className:string;expanded:boolean;detailsId:string;disabled?:boolean;onToggle:()=>void;
}){
 return <Button variant="secondary" size="compact" className={className}
  aria-expanded={expanded} aria-controls={expanded?detailsId:undefined} disabled={disabled}
  onPointerDown={preserveTextFocusOnPointerDown} onClick={onToggle}>
   More details <span aria-hidden="true">{expanded?'⌄':'⌃'}</span>
 </Button>;
}
