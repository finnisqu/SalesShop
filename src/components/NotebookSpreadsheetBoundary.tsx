import {Component,lazy,Suspense,type ComponentProps,type ReactNode} from 'react';

// Keep the Univer runtime and its CSS out of this module's eager import graph.
// Define the lazy component once so ordinary object edits never reset its identity.
const SpreadsheetObjectEditor=lazy(()=>import('./SpreadsheetObjectEditor').then(module=>({
 default:module.SpreadsheetObjectEditor,
})));
type EditorProps=ComponentProps<typeof SpreadsheetObjectEditor>;

function SheetPlaceholder({failed=false}:{failed?:boolean}){
 return <div className="spreadsheet-object-editor is-preview">
  <div className="spreadsheet-object-label">Sheet</div>
  <div className="spreadsheet-object-host">
   <p role={failed?'alert':'status'} style={{padding:12,margin:0,fontSize:12}}>
    {failed?'Unable to open spreadsheet. Save any other work before reloading SalesShop.':'Loading spreadsheet…'}
   </p>
  </div>
 </div>;
}

class SheetErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?<SheetPlaceholder failed/>:this.props.children;}
}

export function NotebookSpreadsheetBoundary(props:EditorProps){
 return <SheetErrorBoundary key={props.objectId}>
  <Suspense fallback={<SheetPlaceholder/>}>
   <SpreadsheetObjectEditor {...props}/>
  </Suspense>
 </SheetErrorBoundary>;
}
