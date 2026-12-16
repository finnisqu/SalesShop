import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {Project} from '../types/crm';
import {useCrmStore} from './crmStore';
import {localCrmRepository} from '../data/crmRepository';

vi.mock('../data/crmRepository',()=>({
  localCrmRepository:{load:vi.fn(()=>null),save:vi.fn()},
}));

const startingDeal:Project={
  id:'deal-a',name:'Stone package',stage:'Discovery',pipeline:'commercial',
  amount:125000,createdAt:'2026-11-05T12:00:00.000Z',
  updatedAt:'2026-11-05T12:00:00.000Z',
};
const current=()=>useCrmStore.getState().projects.find(p=>p.id==='deal-a')!;

describe('CRM Deal inline and partial edit data integrity',()=>{
  beforeEach(()=>{
    useCrmStore.setState({hydrated:true,companies:[],contacts:[],
      projects:[{...startingDeal}],activities:[]});
  });

  it('keeps the deal amount and pipeline on stage-only mobile edits',()=>{
    useCrmStore.getState().updateProject('deal-a',{stage:'Bid Sent'},{source:'manual'});
    expect(current()).toMatchObject({stage:'Bid Sent',amount:125000,pipeline:'commercial'});
    const events=useCrmStore.getState().activities;
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({type:'project-stage-changed',projectId:'deal-a'});
    expect(events[0].metadata).toMatchObject({fromStage:'Discovery',toStage:'Bid Sent',source:'manual'});
  });

  it('keeps the deal amount when editing name, due date and pipeline',()=>{
    useCrmStore.getState().updateProject('deal-a',{
      name:'Updated stone package',dueDate:'2026-11-20',pipeline:'multifamily',
    });
    expect(current()).toMatchObject({amount:125000,name:'Updated stone package',
      dueDate:'2026-11-20',pipeline:'multifamily'});
    expect(useCrmStore.getState().activities).toHaveLength(0);
  });


  it('preserves the first bid date through repeated internally and externally caused reschedules',()=>{
    useCrmStore.getState().updateProject('deal-a',{dueDate:'2026-11-20'});
    expect(current().originalDueDate).toBe('2026-11-20');
    useCrmStore.getState().updateProject('deal-a',{
      dueDate:'2026-11-25',dueDateResponsibility:'external',dueDateChangeReason:'Builder delayed selection',
    });
    expect(current()).toMatchObject({dueDate:'2026-11-25',originalDueDate:'2026-11-20',
      dueDateResponsibility:'external'});
    expect(current().dueDateHistory?.at(-1)).toMatchObject({
      from:'2026-11-20',to:'2026-11-25',responsibility:'external',reason:'Builder delayed selection'});
    useCrmStore.getState().updateProject('deal-a',{dueDate:'2026-11-28'});
    expect(current().originalDueDate).toBe('2026-11-20');
    expect(current().dueDateHistory?.at(-1)?.responsibility).toBe('neutral');
    expect(current().dueDateHistory).toHaveLength(2);
  });

  it('does not invent a historical original date for older imported Deals',()=>{
    useCrmStore.setState({projects:[{...startingDeal,dueDate:'2026-11-11'}]});
    expect(current().originalDueDate).toBeUndefined();
    useCrmStore.getState().updateProject('deal-a',{dueDate:'2026-11-19'});
    expect(current().originalDueDate).toBe('2026-11-11');
  });

  it('supports setting zero and intentionally clearing an amount',()=>{
    useCrmStore.getState().updateProject('deal-a',{amount:0});
    expect(current().amount).toBe(0);
    useCrmStore.getState().updateProject('deal-a',{amount:undefined});
    expect(current().amount).toBeUndefined();
  });

  it('rejects invalid numeric values without altering a valid amount',()=>{
    useCrmStore.getState().updateProject('deal-a',{amount:Infinity});
    expect(current().amount).toBe(125000);
    useCrmStore.getState().updateProject('deal-a',{amount:Number.NaN});
    expect(current().amount).toBe(125000);
  });

  it('does not create an orphan company when a missing Deal is edited',()=>{
    useCrmStore.getState().updateProject('missing-deal',{companyName:'New contractor'});
    expect(useCrmStore.getState().companies).toHaveLength(0);
    expect(useCrmStore.getState().projects).toHaveLength(1);
  });

  it('persists an initial bid date once and preserves it when the date moves',()=>{
    const save=vi.mocked(localCrmRepository.save);
    save.mockClear();
    const store=useCrmStore.getState();
    const id=store.createProject('Sunscapes fixture','Discovery',{
      dueDate:'2026-12-29',pipeline:'commercial',nextAction:'  Send pricing  ',
    })!;
    const saved=useCrmStore.getState().projects.find(row=>row.id===id)!;
    expect(saved).toMatchObject({dueDate:'2026-12-29',originalDueDate:'2026-12-29',
      dueDateResponsibility:'neutral',pipeline:'commercial',nextAction:'Send pricing'});
    expect(saved.dueDateHistory).toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].projects).toContainEqual(saved);
    store.updateProject(id,{dueDate:'2026-12-30'});
    expect(useCrmStore.getState().projects.find(row=>row.id===id)).toMatchObject({
      dueDate:'2026-12-30',originalDueDate:'2026-12-29',
      dueDateHistory:[{from:'2026-12-29',to:'2026-12-30'}]});
  });

  it('rejects an impossible calendar date before creating a Deal, Company or activity',()=>{
    const save=vi.mocked(localCrmRepository.save);
    save.mockClear();
    expect(()=>useCrmStore.getState().createProject('Invalid fixture','Discovery',{
      companyName:'Should not be created',dueDate:'2026-02-29',
    })).toThrow('Enter a valid bid due date.');
    expect(save).not.toHaveBeenCalled();
    expect(useCrmStore.getState()).toMatchObject({companies:[],activities:[],projects:[startingDeal]});
  });
});
