import type {PointerEvent} from 'react';

/** Keep a sheet from moving between pointer-down and activation when replacing a text input. */
export function preserveTextFocusOnPointerDown(event:PointerEvent<HTMLElement>){
 if(event.button===0&&document.activeElement?.matches('input,textarea')){
  // Keyboard activation and the click itself are unaffected. The action
  // can then focus the next field or return focus to its own trigger.
  event.preventDefault();
 }
}
