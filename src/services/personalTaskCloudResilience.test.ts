import {describe,expect,it} from 'vitest';
import {readFileSync} from 'node:fs';

const source=readFileSync(new URL('./personalTaskCloudSync.ts',import.meta.url),'utf8');
describe('Private Tasks reconnect and stale-save contract',()=>{
  it('retries failed edits on reconnect or foreground with a throttle',()=>{
    expect(source).toContain("window.addEventListener('online',retryWhenOnline)");
    expect(source).toContain('const retryWhenOnline=()=>retryFailed();');
    expect(source).toContain('window.addEventListener(TASK_CLOUD_RETRY_EVENT,retryOnDemand)');
    expect(source).toContain("document.addEventListener('visibilitychange',retryWhenVisible)");
    expect(source).toContain("store.getState().syncStatus!=='error'");
    expect(source).toContain('Date.now()-lastRecoveryRetry<15000');
  });
  it('does not send an old account task document after switching scope',()=>{
    expect(source).toContain('const active=()=>!cancelled&&store.getState().scope===scope;');
    expect(source).toContain('if(!active())return;');
    expect(source).toContain("window.removeEventListener('online',retryWhenOnline)");
    expect(source).toContain("document.removeEventListener('visibilitychange',retryWhenVisible)");
  });
  it('offers a scoped retry in the Tasks footer without exposing it in role preview',()=>{
    const tasks=readFileSync(new URL('../components/TasksWorkspace.tsx',import.meta.url),'utf8');
    expect(tasks).toContain("mode==='cloud'&&!rolePreview&&scope&&storedScope===scope&&syncStatus==='error'");
    expect(tasks).toContain('onClick={()=>requestPersonalTaskCloudRetry(scope)}>Retry sync');
    expect(tasks).toContain('<span role="status">');
    expect(tasks).not.toContain('Retry by reopening Tasks');
  });
  it('keeps pending status until a newer Task edit finishes saving',()=>{
    expect(source).toContain('!dirty&&!timer&&store.getState().tasks===merged');
    expect(source).toContain('if(saving){dirty=true;return;}');
    expect(source).toContain('if(dirty&&active()){dirty=false;queue();}');
    expect(source).toContain("if(active()&&!dirty&&!timer)status('error'");
  });
});
