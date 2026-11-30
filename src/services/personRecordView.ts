import type { Activity, Company, Contact, Project } from '../types/crm';
import type { Quote } from '../types/quote';
import {activityRelations} from './activityRelations';
import type {DealPersonLink} from '../store/dealPeopleStore';

export interface PersonLinkedDeal {
  project: Project;
  quoteCount: number;
  directLink?: DealPersonLink;
}

/** A person's history must never silently inherit their company's activity log. */
export function personRecordView(
  person: Contact,
  companies: readonly Company[],
  activities: readonly Activity[],
  projects: readonly Project[] = [],
  quotes: readonly Quote[] = [],
  directLinks: readonly DealPersonLink[] = [],
) {
  const company = companies.find((item) => item.id === person.companyId) ?? null;
  // Multiple People can participate in one interaction; later-added
  // associations must appear in every explicitly linked Person's history.
  const directActivities = activities.filter(activity =>
    activity.contactId===person.id||
    activityRelations(activity).some(link=>link.type==='contact'&&link.id===person.id))
    .slice().sort((a,b) => b.occurredAt.localeCompare(a.occurredAt));
  // A matching company or name is never evidence that someone participates
  // in a Deal. Only explicit direct or accessible Quote contact links count.
  const ownQuotes = quotes.filter(quote =>
    !quote.archivedAt && quote.contactId === person.id && Boolean(quote.projectId));
  const directByDeal = new Map(directLinks.filter(link => link.personId === person.id)
    .map(link => [link.dealId, link]));
  const linkedDeals = projects.flatMap<PersonLinkedDeal>(project => {
    const quoteCount = ownQuotes.filter(quote => quote.projectId === project.id).length;
    const directLink = directByDeal.get(project.id);
    return quoteCount || directLink ? [{ project, quoteCount, directLink }] : [];
  }).sort((a,b) => b.project.updatedAt.localeCompare(a.project.updatedAt));
  return { company, directActivities, linkedDeals };
}
