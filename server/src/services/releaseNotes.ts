import type { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

type ReleaseItem = { title: string; body: string; roles: UserRole[] };
export type Release = { id: string; date: string; title: string; items: ReleaseItem[] };

const STAFF: UserRole[] = ['Coordinator', 'Manager', 'Admin'];
const STAFF_FIN: UserRole[] = ['Coordinator', 'Manager', 'Admin', 'Finance'];

/**
 * Newest first. Every user-visible change gets an item here (see .cursor/rules/release-notes.mdc).
 * Same day → add to that day's entry; otherwise add a new entry at the top.
 * On API start users get a bell notification; adding items to an announced release re-notifies.
 */
export const RELEASES: Release[] = [
  {
    id: '2026-12-24',
    date: '2026-12-24',
    title: "What's new in Inspection Hub — 24 December 2026",
    items: [
      {
        title: 'Bulk upload from a CSV file',
        body: 'Bulk upload on Inspectors, Job types and Settings → Users now takes a CSV file instead of pasted text. Click Bulk upload → Download the CSV template, fill it in Excel, save as CSV and choose the file. The app checks every row first and lists any problems (e.g. a bad email or date) before importing. Department can be a code or a name, Excel dates are accepted, and employee certificates and job-type required certificates can be included (one per row).',
        roles: STAFF,
      },
      {
        title: 'Competency matrix per department',
        body: 'The Competency matrix now shows only the qualifications used in that department — those required by its job types or held by its inspectors — so coverage % and gaps reflect the department. To record a qualification that is not listed, use “Show another qualification…” above the matrix.',
        roles: STAFF,
      },
    ],
  },
  {
    id: '2026-12-23',
    date: '2026-12-23',
    title: "What's new in Inspection Hub — December 2026",
    items: [
      {
        title: 'Location pick-list',
        body: 'Job Location is now a list of Qatar sites (Doha, Mesaieed (MIC), Ras Laffan (RLIC)…). Type to filter, or add a new place with “+ Add … to the list”. The list is managed under Settings → Job locations.',
        roles: STAFF,
      },
      {
        title: 'Number of days',
        body: 'New job, Edit job, Job detail and board cards show the number of days between start and end (both days included).',
        roles: STAFF,
      },
      {
        title: 'Search when assigning inspectors',
        body: 'The inspector field in New job and Manage team is a search box (name or employee no.). Your job’s own department is listed first.',
        roles: STAFF,
      },
      {
        title: 'Quick scheduling from the Planner',
        body: 'Click or drag across days on an inspector’s row in the Planner to add them to an open job or create a short job, with double-booking and leave warnings.',
        roles: STAFF,
      },
      {
        title: 'Cancelled jobs',
        body: 'The Jobs board has a Cancelled column with the reason. Reports show a Cancelled jobs count and list. Cancelled jobs no longer count toward utilization, activity or cost figures.',
        roles: STAFF_FIN,
      },
      {
        title: 'One billable rate per job type',
        body: 'The day / hour rate on each job type is the client billable rate. Job Price is calculated automatically as the team total (days × day rate, or hours × hour rate) unless you type a different price. Billable rate is no longer on the inspector profile.',
        roles: STAFF_FIN,
      },
      {
        title: 'Allocated hours on team jobs',
        body: 'Est. hours are now split across the team by days on site, so a 64 h job with two inspectors shows 64 h allocated (not 128 h) in progress, planner and dashboard load.',
        roles: STAFF,
      },
      {
        title: 'Map shows job sites',
        body: 'The Jobs map now pins each job at its own location, not the client’s office. You can add optional site coordinates on a job (paste "lat, lng" or a Google Maps link), and set a pin for each place under Settings → Job locations. Jobs with no location show as a hollow, approximate dot at the client office. Client coordinates are now labelled as the office and appear only when “Show client offices” is ticked.',
        roles: STAFF_FIN,
      },
    ],
  },
];

export function releasesForRole(role: UserRole): Release[] {
  return RELEASES.map((r) => ({ ...r, items: r.items.filter((i) => i.roles.includes(role)) })).filter(
    (r) => r.items.length > 0
  );
}

/** Hash on the current page; the app banner re-opens when it sees it. */
export const WHATS_NEW_LINK = '#whats-new';

/**
 * One bell notification per release per user (matched by title). If items were added to a
 * release since it was posted, the notification text is updated and marked unread again.
 */
export async function postReleaseNotifications() {
  const users = await prisma.user.findMany({ select: { email: true, role: true } });
  let created = 0;
  await prisma.notification.updateMany({
    where: { title: { in: RELEASES.map((r) => r.title) }, NOT: { link: WHATS_NEW_LINK } },
    data: { link: WHATS_NEW_LINK },
  });
  for (const release of RELEASES) {
    for (const u of users) {
      const items = release.items.filter((i) => i.roles.includes(u.role));
      if (items.length === 0) continue;
      const body = `${items.map((i) => i.title).join(' · ')}. Open for details.`;
      const exists = await prisma.notification.findFirst({
        where: { userEmail: u.email, title: release.title },
        select: { id: true, body: true },
      });
      if (exists) {
        if (exists.body !== body) {
          await prisma.notification.update({ where: { id: exists.id }, data: { body, read: false } });
          created += 1;
        }
        continue;
      }
      await prisma.notification.create({
        data: { userEmail: u.email, title: release.title, body, link: WHATS_NEW_LINK },
      });
      created += 1;
    }
  }
  return created;
}
