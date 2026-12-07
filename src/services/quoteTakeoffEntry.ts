import type {Quote,QuoteSection} from '../types/quote';
import {needsManualTakeoffConfirmation} from './quoteTakeoffsLite';
export function confirmMeasuredTakeoff(quote:Quote,section:QuoteSection):boolean {
 return !needsManualTakeoffConfirmation(quote,section)||window.confirm(
  'This Area has manual square footage. Adding measured pieces replaces the manual SF basis; linked selling quantities may change as you enter dimensions. Continue? You can Undo.'
 );
}
