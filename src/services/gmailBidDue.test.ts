import {describe,expect,it} from 'vitest';
import type {GmailThreadSummary} from './gmailRead359a';
import {gmailBidDueCandidates,validGmailBidDate} from './gmailBidDue';

const thread=(id:string,subject:string,snippet:string,from='Bid desk <bids@builder.test>',
 date='2026-12-10T13:00:00.000Z'):GmailThreadSummary=>({
 id,subject,snippet,from,date,participants:[],messageCount:1,
});

describe('Gmail bid review candidates',()=>{
 it('keeps different GCs and time cutoffs under one project without guessing an authority',()=>{
  const [a,b]=gmailBidDueCandidates([
   thread('alpha','ITB - Advanced Manufacturing Center','GC: H.M. Kern | Bid due Wednesday, Dec 16 at 10:00 AM ET'),
   thread('bravo','FW: Invitation to Bid: Advanced Manufacturing Center',
    'GC: Cooper Tacia | Proposals due December 16, 2026 at 3 PM ET'),
  ]);
  expect(a.project).toBe('Advanced Manufacturing Center');
  expect(a.projectKey).toBe(b.projectKey);
  expect(a.gc).toBe('H.M. Kern');
  expect(b.gc).toBe('Cooper Tacia');
  expect(a.cutoffs).toEqual([{date:'2026-12-16',sourceText:'Bid due Wednesday, Dec 16 at 10:00 AM ET',inferredYear:true}]);
  expect(b.cutoffs).toEqual([{date:'2026-12-16',sourceText:'Proposals due December 16, 2026 at 3 PM ET',inferredYear:false}]);
 });
 it('leaves GC unknown when the email is a portal notification, and distinguishes venue dates',()=>{
  const [item]=gmailBidDueCandidates([thread('alpha','ITB: Kendall Crossing',
   'Site visit January 2 at 2 PM. Bid deadline Jan 4 at 5 PM ET.',
   'BuildingConnected <notifications@portal.test>')]);
  expect(item.gc).toBeNull();
  expect(item.sender).toBe('BuildingConnected');
  expect(item.cutoffs).toEqual([{date:'2027-01-04',sourceText:'Bid deadline Jan 4 at 5 PM ET',inferredYear:true}]);
 });
 it('does not infer a date from context unrelated to a cutoff label or cross subject boundaries',()=>{
  const [row]=gmailBidDueCandidates([
   thread('alpha','ITB: Charter School | Bid due','Dec 10 plans released. Please see plans and specs.'),
  ]);
  expect(row.project).toBe('Charter School');
  expect(row.cutoffs).toEqual([]);
 });
 it('keeps multiple explicitly described cutoffs instead of selecting one',()=>{
  const [row]=gmailBidDueCandidates([thread('alpha','Bid invite: Peak Church',
   'Bid due Dec 9, 2026 at 11 AM; Bid due 2026-12-10 at 2 PM ET.')]);
  expect(row.cutoffs.map(c=>c.date)).toEqual(['2026-12-09','2026-12-10']);
 });
 it('does not suggest relative, locale-ambiguous, or truncated numeric deadlines',()=>{
  const phrases=['Bids due next Friday','Bid deadline tomorrow at 2 PM','Bid due 4/5/2027',
   'Bid due 12/16/26 at 10 AM','Project walkthrough 12/16 at noon'];
  for(const phrase of phrases){
   const [row]=gmailBidDueCandidates([thread('alpha','ITB: Maple Office',phrase)]);
   expect(row.cutoffs,phrase).toEqual([]);
  }
  const [row]=gmailBidDueCandidates([thread('alpha','ITB: Maple Office','Bid due 12/16/2026 at 10 AM')]);
  expect(row.cutoffs[0].date).toBe('2026-12-16');
 });
 it('does not treat non-bid deadlines or invalid calendar days as bid cutoffs',()=>{
  expect(gmailBidDueCandidates([thread('alpha','Invoice reminder','Payment due December 2')])).toEqual([]);
  const [row]=gmailBidDueCandidates([thread('alpha','ITB: Cedar House',
   'Bid due 2027-02-29. An attachment includes the information.')]);
  expect(row.cutoffs).toEqual([]);
  expect(validGmailBidDate('2028-02-29')).toBe(true);
  expect(validGmailBidDate('2026-04-31')).toBe(false);
 });
});
