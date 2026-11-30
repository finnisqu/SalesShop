import {describe,expect,it} from 'vitest';
import type {Activity,Project} from '../types/crm';
import type {PersonalTask} from '../store/personalTaskStore';
import type {Quote} from '../types/quote';
import {buildSalesCalendarEvents,personalCalendarSources,recentHomeItems,calendarDayCounts,calendarMonthDays,calendarCompactMonthDays,calendarWeekDays,isoLocalDay,localDateKey} from './salesCalendar';
import {completedTaskActivityId} from './taskActivityWorkflow';
const task=(id:string,dueDate?:string,extra:Partial<PersonalTask>={})=>({
 id,title:'Task '+id,dueDate,status:'open',createdAt:'2026-11-01T12:00:00Z',
 updatedAt:'2026-11-01T12:00:00Z',...extra,
}) as PersonalTask;
const deal=(dueDate:string):Project=>({
 id:'d1',name:'Riverwalk Apartments',stage:'Intent to Bid',dueDate,
 createdAt:'2026-11-01T12:00:00Z',updatedAt:'2026-11-01T12:00:00Z',
});
const quote=(id:string):Quote=>({
 id,title:'Bid '+id,ownerUserId:'u1',
}) as unknown as Quote;
const activity=(id:string,type:Activity['type'],occurredAt:string,
 metadata?:Activity['metadata'],extra:Partial<Activity>={}):Activity=>({
 id,type,occurredAt,summary:'Spoke with builder',metadata,...extra,
});
describe('SalesShop shared Calendar',()=>{
 it('generates exactly six local-date rows with padding for month boundaries',()=>{
  const days=calendarMonthDays(2026,10);
  expect(days).toHaveLength(42);
  expect(days[0]).toBe('2026-11-01');
  expect(days[29]).toBe('2026-11-30');
  expect(days.at(-1)).toBe('2026-12-12');
  const feb=calendarMonthDays(2027,1);
  expect(feb).toHaveLength(42);
  expect(feb[0]).toBe('2027-01-31');
 });
 it('uses only four or five weeks when the Home month fits, without losing dates',()=>{
  const november=calendarCompactMonthDays(2026,10);
  expect(november).toHaveLength(35);
  expect(november.at(-1)).toBe('2026-12-05');
  const february=calendarCompactMonthDays(2026,1);
  expect(february).toHaveLength(28);
  expect(february.at(-1)).toBe('2026-02-28');
  expect(calendarCompactMonthDays(2026,7)).toHaveLength(42);
 });
 it('builds a seven-day week without UTC shifts at DST and month boundaries',()=>{
  expect(calendarWeekDays('2026-11-03')).toEqual([
   '2026-11-01','2026-11-02','2026-11-03','2026-11-04',
   '2026-11-05','2026-11-06','2026-11-07'
  ]);
  expect(calendarWeekDays('2026-03-08')).toEqual([
   '2026-03-08','2026-03-09','2026-03-10','2026-03-11',
   '2026-03-12','2026-03-13','2026-03-14'
  ]);
  expect(calendarWeekDays('2026-11-30').at(-1)).toBe('2026-12-05');
 });
 it('shows only authored or personally linked CRM dates on cloud Home',()=>{
  const ownQuote={...quote('q-own'),projectId:'mine'};
  const ownTask=task('mytask',undefined,{
   associations:[{type:'project',id:'linked'}],
  });
  const sharedDeals=[
   {...deal('2026-11-05'),id:'mine'},
   {...deal('2026-11-05'),id:'linked'},
   {...deal('2026-11-05'),id:'other'},
  ];
  const activityItems=[
   activity('authored','manual-touchpoint','2026-11-03T12:00:00Z',
    {recordedByUserId:'me'},{contactId:'person'}),
   activity('team','manual-touchpoint','2026-11-03T12:00:00Z',
    {recordedByUserId:'coworker'},{contactId:'other-person'}),
   activity('quote','manual-touchpoint','2026-11-03T12:00:00Z',
    undefined,{quoteId:'q-own'}),
   activity('unowned','manual-touchpoint','2026-11-03T12:00:00Z',
    undefined,{quoteId:'q-other'}),
  ];
  const cloud=personalCalendarSources('cloud','me',[ownQuote],[ownTask],sharedDeals,activityItems);
  expect(cloud.deals.map(d=>d.id)).toEqual(['mine','linked']);
  expect(cloud.activities.map(a=>a.id)).toEqual(['authored','quote']);
  expect(personalCalendarSources('cloud',undefined,[ownQuote],[ownTask],sharedDeals,activityItems))
   .toEqual({deals:[],activities:[]});
  expect(personalCalendarSources('local',undefined,[],[],sharedDeals,activityItems).deals).toHaveLength(3);
 });
 it('uses exactly one bid badge when a Deal has an automatic submission Task',()=>{
  const date='2026-11-12';
  const submission=task('task_deal_submit_d1',date,{
   title:'Submit quote · Riverwalk Apartments',
   sourceObjectId:'deal-submit:d1',
   linked:{type:'project',id:'d1'},
   priority:'urgent',
  });
  const events=buildSalesCalendarEvents([submission],[deal(date)],[],[]);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({
   kind:'bid',recordType:'task',recordId:'task_deal_submit_d1',urgent:true,
  });
  expect(calendarDayCounts(events,date)).toMatchObject({bid:1,task:0,total:1,urgent:1});
 });
 it('recognizes a linked manual Submit Quote task as the sole bid badge',()=>{
  const due='2026-11-13';
  const existing=task('manual',due,{
   title:'Submit quote for Riverwalk',linked:{type:'project',id:'d1'},
   priority:'high',
  });
  const events=buildSalesCalendarEvents([existing],[deal(due)],[],[]);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({kind:'bid',recordType:'task',recordId:'manual'});
 });
 it('counts pending follow-ups as ordinary Tasks and never counts Activity logs',()=>{
  const date='2026-11-06';
  const followUp=task('followup',date,{type:'follow-up',status:'open'});
  const events=buildSalesCalendarEvents([followUp],[],[
   activity('call','manual-touchpoint','2026-11-03T12:00:00',
    {interactionMethod:'call'}),
  ],[]);
  expect(calendarDayCounts(events,date)).toEqual({task:1,bid:0,urgent:0,total:1});
  expect(calendarDayCounts(events,'2026-11-03')).toEqual({task:0,bid:0,urgent:0,total:0});
  expect(events[0].detail).toBe('');
 });
 it('shows up to two current CRM association names in authored order, without status duplicates',()=>{
  const due='2026-11-06';
  const linked=task('linked',due,{
   title:'Price the job',associations:[
    {type:'project',id:'d1',label:'Old deal name'},
    {type:'contact',id:'c1'},
    {type:'company',id:'co1'},
    {type:'quote',id:'q1'},
   ],
  });
  const context={
   contacts:[{id:'c1',name:'Aaron Case',createdAt:'2026-11-01',updatedAt:'2026-11-01'}],
   companies:[{id:'co1',name:'Acme Builder',kind:'customer' as const,createdAt:'2026-11-01',updatedAt:'2026-11-01'}],
  };
  const events=buildSalesCalendarEvents([linked],[deal(due)],[],[quote('q1')],context);
  expect(events.find(event=>event.id==='task:linked')?.detail)
   .toBe('Riverwalk Apartments · Aaron Case');
  expect(buildSalesCalendarEvents([task('none',due)],[],[],[],context)[0].detail).toBe('');
 });
 it('suppresses title-visible Deal and Person names on automatic bid and follow-up Tasks',()=>{
  const due='2026-11-10';
  const context={
   contacts:[{id:'c1',name:'Aaron Case',createdAt:due,updatedAt:due}],
   companies:[{id:'co1',name:'Acme Builder',kind:'customer' as const,createdAt:due,updatedAt:due}],
  };
  const bid=task('submit',due,{
   title:'Submit quote · RIVERWALK APARTMENTS',
   sourceObjectId:'deal-submit:d1',type:'todo',
   associations:[{type:'project',id:'d1'},{type:'company',id:'co1'},{type:'contact',id:'c1'}],
  });
  const followUp=task('follow',due,{
   title:'Follow up · Aaron Case',type:'follow-up',
   associations:[{type:'contact',id:'c1'},{type:'project',id:'d1'},{type:'company',id:'co1'}],
  });
  const onlyContact=task('only',due,{
   title:'Follow up: Aaron Case',type:'follow-up',associations:[{type:'contact',id:'c1'}],
  });
  const events=buildSalesCalendarEvents([bid,followUp,onlyContact],[deal(due)],[],[],context);
  expect(events.find(event=>event.id==='task:submit')?.detail).toBe('Acme Builder · Aaron Case');
  expect(events.find(event=>event.id==='task:follow')?.detail).toBe('Riverwalk Apartments · Acme Builder');
  expect(events.find(event=>event.id==='task:only')?.detail).toBe('');
 });
 it('omits title-visible Quote names while keeping unrelated association names',()=>{
  const due='2026-11-10';
  const linkedQuote={...quote('q1'),title:'Bid for Riverwalk Apartments',projectId:'d1',contactId:'c1'};
  const followUp=task('follow-quote',due,{
   title:'Follow up · Bid for Riverwalk Apartments',type:'follow-up',
   associations:[{type:'quote',id:'q1'},{type:'project',id:'d1'},{type:'contact',id:'c1'}],
  });
  const context={contacts:[{id:'c1',name:'Aaron Case',createdAt:due,updatedAt:due}],companies:[]};
  const events=buildSalesCalendarEvents([followUp],[deal(due)],[],[linkedQuote],context);
  expect(events.find(event=>event.id==='task:follow-quote')?.detail).toBe('Aaron Case');
 });
 it('keeps legitimate CRM names when only part of a word appears in the title',()=>{
  const due='2026-11-10';
  const context={contacts:[{id:'c1',name:'Case',createdAt:due,updatedAt:due}],
   companies:[{id:'co1',name:'Acme Builder',kind:'customer' as const,createdAt:due,updatedAt:due}]};
  const item=task('partial',due,{
   title:'Review Casework estimate with Acme Builder',associations:[
    {type:'contact',id:'c1'},{type:'company',id:'co1'}],
  });
  expect(buildSalesCalendarEvents([item],[],[],[],context)[0].detail).toBe('Case');
 });
 it('skips deleted, duplicate, inaccessible, and notebook links without leaking old labels',()=>{
  const due='2026-11-06';
  const t=task('mixed',due,{associations:[
   {type:'notebook',id:'n1',label:'Personal notes'},
   {type:'quote',id:'private',label:'Private quote'},
   {type:'project',id:'missing',label:'Deleted project'},
   {type:'contact',id:'c1'},
   {type:'company',id:'co1'},
  ]});
  const context={
   contacts:[{id:'c1',name:'Aaron Case',createdAt:due,updatedAt:due}],
   companies:[{id:'co1',name:'Aaron Case',kind:'customer' as const,createdAt:due,updatedAt:due}],
  };
  expect(buildSalesCalendarEvents([t],[],[],[],context)[0].detail).toBe('Aaron Case');
 });
 it('uses associated Company for fallback Deal deadline and related records for quote follow-ups',()=>{
  const due='2026-11-06';
  const context={contacts:[{id:'c1',name:'Aaron Case',createdAt:due,updatedAt:due}],
   companies:[{id:'co1',name:'Acme Builder',kind:'customer' as const,createdAt:due,updatedAt:due}]};
  const d={...deal(due),companyId:'co1'};
  expect(buildSalesCalendarEvents([],[d],[],[],context)[0].detail).toBe('Acme Builder');
  const followup=activity('plan','quote-follow-up','2026-11-03T12:00:00Z',
   {followUpAction:'scheduled',followUpDueDate:due},{quoteId:'q1'});
  const q={...quote('q1'),projectId:'d1',contactId:'c1'};
  const events=buildSalesCalendarEvents([],[{...d,dueDate:undefined}],[followup],[q],context);
  expect(events).toHaveLength(1);
  expect(events[0].detail).toBe('Riverwalk Apartments · Aaron Case');
 });
 it('keeps only outstanding Tasks and bids in the agenda',()=>{
  const date='2026-11-03';
  const events=buildSalesCalendarEvents(
   [task('a',date),task('b',date,{status:'completed',completedAt:date+'T16:00:00Z'})],
   [deal(date)],
   [activity('call','manual-touchpoint',date+'T12:45:00',{
     interactionMethod:'video-call',notes:'Discussed schedule'}, {contactId:'c1'})],
   []
  );
  expect(calendarDayCounts(events,date)).toEqual({task:1,bid:1,urgent:0,total:2});
  expect(events.some(event=>event.id==='task:b'||event.id==='activity:call')).toBe(false);
 });
 it('shows unlinked interactions in Recents without creating calendar work',()=>{
  const logged=activity('unlinked','manual-touchpoint','2026-11-03T14:00:00',
   {interactionMethod:'email'});
  expect(buildSalesCalendarEvents([],[],[logged],[])).toEqual([]);
  expect(recentHomeItems([],[logged],[],'local:user')[0])
   .toMatchObject({kind:'activity',recordId:'unlinked'});
 });
 it('shows only the latest active quote follow-up without private quote leakage',()=>{
  const activities=[
   activity('old','quote-follow-up','2026-11-01T12:00:00Z',{
    followUpAction:'scheduled',followUpDueDate:'2026-11-08'},{quoteId:'q1'}),
   activity('new','quote-follow-up','2026-11-02T12:00:00Z',{
    followUpAction:'scheduled',followUpDueDate:'2026-11-09'},{quoteId:'q1'}),
   activity('private','manual-touchpoint','2026-11-03T12:00:00Z',{
    interactionMethod:'text'},{quoteId:'q2',projectId:'d1'}),
  ];
  const onlyMine=buildSalesCalendarEvents([],[],activities,[quote('q1')]);
  expect(onlyMine.map(e=>e.date)).toEqual(['2026-11-09']);
  expect(onlyMine[0]).toMatchObject({kind:'task',recordType:'quote',recordId:'q1'});
  expect(buildSalesCalendarEvents([],[],[
   ...activities,activity('clear','quote-follow-up','2026-11-04T12:00:00Z',{
    followUpAction:'cleared'},{quoteId:'q1'})],[quote('q1')])).toHaveLength(0);
 });
 it('does not revive a legacy quote follow-up after its linked Task was completed',()=>{
  const date='2026-11-09';
  const planned=activity('plan','quote-follow-up','2026-11-03T12:00:00Z',{
   followUpAction:'scheduled',followUpDueDate:date,
  },{quoteId:'q1'});
  const done=task('followup',date,{
   type:'follow-up',status:'completed',completedAt:'2026-11-09T16:00:00Z',
   associations:[{type:'quote',id:'q1'}],
  });
  const events=buildSalesCalendarEvents([done],[],[planned],[quote('q1')]);
  expect(events).toEqual([]);
  expect(calendarDayCounts(events,date).total).toBe(0);
 });
 it('removes completed and canceled bid Tasks without reviving the raw Deal date',()=>{
  const date='2026-11-04';
  const completed=task('submit',date,{
   title:'Submit quote · Riverwalk Apartments',
   sourceObjectId:'deal-submit:d1',status:'completed',
   completedAt:'2026-11-04T18:00:00Z',
  });
  expect(buildSalesCalendarEvents([completed],[deal(date)],[],[])).toEqual([]);
  const canceled={...completed,status:'canceled' as const,completedAt:undefined};
  expect(buildSalesCalendarEvents([canceled],[deal(date)],[],[])).toEqual([]);
  const deleted={...completed,deletedAt:'2026-11-04T19:00:00Z'};
  expect(buildSalesCalendarEvents([deleted],[deal(date)],[],[])).toEqual([]);
 });
 it('clears the fallback bid deadline after the Deal is submitted',()=>{
  const submitted={...deal('2026-11-04'),stage:'Bid Sent' as const};
  expect(buildSalesCalendarEvents([],[submitted],[],[])).toEqual([]);
 });
 it('merges completed tasks and logged CRM interactions into Recents',()=>{
  const done=task('t1','2026-11-04',{
   status:'completed',completedAt:'2026-11-04T19:00:00Z',
  });
  const logged=activity('call','manual-touchpoint','2026-11-04T20:00:00Z',
   {interactionMethod:'call',notes:'Reviewed quote'});
  const recent=recentHomeItems([done],[logged],[],'local:user');
  expect(recent.map(item=>item.kind)).toEqual(['activity','completed-task']);
  expect(recent[1].title).toBe('Task t1');
 });
 it('shows one Recents entry for a Task that completed through logging Activity',()=>{
  const scope='local:user';
  const completed=task('task-logged','2026-11-04',{
   status:'completed',completedAt:'2026-11-04T19:00:00Z',
  });
  const logged=activity(completedTaskActivityId(completed.id,scope),
   'manual-touchpoint','2026-11-04T19:00:00Z',
   {interactionMethod:'call'});
  const recent=recentHomeItems([completed],[logged],[],scope);
  expect(recent).toHaveLength(1);
  expect(recent[0].kind).toBe('activity');
 });
 it('reopened Tasks appear in the agenda and leave completed Recents',()=>{
  const date='2026-11-04';
  const reopened=task('again',date,{status:'open',completedAt:undefined});
  expect(buildSalesCalendarEvents([reopened],[],[],[])).toHaveLength(1);
  expect(recentHomeItems([reopened],[],[],'local:user')).toHaveLength(0);
 });
 it('does not invent deadlines for anytime or canceled tasks',()=>{
  const items=buildSalesCalendarEvents([
   task('none'),task('canceled','2026-11-03',{status:'canceled'}),
   task('deleted','2026-11-03',{deletedAt:'2026-11-03T12:00:00Z'})
  ],[],[],[]);
  expect(items).toHaveLength(0);
 });
 it('uses local calendar-day semantics rather than UTC string truncation',()=>{
  const clock=new Date(2026,10,3,23,40);
  expect(isoLocalDay(clock.toISOString())).toBe(localDateKey(clock));
  expect(isoLocalDay('not-a-date')).toBeNull();
 });
 it('keeps assigned Deals and their external quote history in personal cloud sources',()=>{
  const assigned={...deal('2026-11-09'),id:'mine',assignedUserId:'me'};
  const sent=activity('external','quote-sent','2026-11-09T17:00:00Z',
   {recordedByUserId:'me',externalQuoteSent:true,bidSentDate:'2026-11-09'},
   {projectId:'mine'});
  const sources=personalCalendarSources('cloud','me',[],[],[assigned],[sent]);
  expect(sources.deals.map(item=>item.id)).toEqual(['mine']);
  expect(sources.activities.map(item=>item.id)).toEqual(['external']);
 });
 it('keeps external bids editable as Activity while native deliveries and record creation are system history',()=>{
  const sent=activity('sent','quote-sent','2026-11-09T18:00:00Z',
   {externalQuoteSent:true,bidSentDate:'2026-11-09'});
  const created=activity('created','project-created','2026-11-08T18:00:00Z');
  const email=activity('email','manual-touchpoint','2026-11-07T18:00:00Z',
   {interactionMethod:'email'});
  const recent=recentHomeItems([],[sent,created,email],[],null);
  expect(recent.map(item=>item.kind)).toEqual(['activity','system','activity']);
  expect(recent[0]).toMatchObject({recordId:'sent',activityType:'quote-sent',detail:'External quote · Sent 2026-11-09'});
  const native=activity('native','quote-sent','2026-11-09T19:00:00Z',{deliveryConfirmed:true});
  expect(recentHomeItems([],[native],[],null)[0]).toMatchObject({
   kind:'system',activityType:'quote-sent',detail:'Quote delivered',
  });
  expect(recent[2]).toMatchObject({method:'email'});
 });

});
