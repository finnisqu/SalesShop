import {lazy,type ComponentProps} from 'react';
import {DeferredEditorBoundary} from './DeferredEditorBoundary';

// Declared at module scope, shared by both Notebook panes. Do not import
// Tiptap here at runtime: people who never open Notebook do not need it.
const TextEditor=lazy(()=>import('./TextEditor').then(module=>({default:module.TextEditor})));
type EditorProps=ComponentProps<typeof TextEditor>;

function TextPlaceholder({failed=false}:{failed?:boolean}){
 return <div className="text-editor-layer">
  <p role={failed?'alert':'status'} style={{margin:0,padding:'8px 0',fontSize:13}}>
   {failed?'Unable to open text editor. Save other work before reloading SalesShop.':'Loading text editor…'}
  </p>
 </div>;
}

export function NotebookTextEditorBoundary(props:EditorProps){
 return <DeferredEditorBoundary key={props.entry.id}
  loading={<TextPlaceholder/>} failure={<TextPlaceholder failed/>}>
  <TextEditor {...props}/>
 </DeferredEditorBoundary>;
}
