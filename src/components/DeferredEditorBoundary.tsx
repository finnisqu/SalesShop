import {Component,Suspense,type ReactNode} from 'react';

// A failed lazy import must not unmount the surrounding workspace or trigger
// a reload that could interrupt other unsaved work.
class EditorErrorBoundary extends Component<{
 children:ReactNode;failure:ReactNode;
},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){return this.state.failed?this.props.failure:this.props.children;}
}

export function DeferredEditorBoundary({children,loading,failure}:{
 children:ReactNode;loading:ReactNode;failure:ReactNode;
}){
 return <EditorErrorBoundary failure={failure}>
  <Suspense fallback={loading}>{children}</Suspense>
 </EditorErrorBoundary>;
}
