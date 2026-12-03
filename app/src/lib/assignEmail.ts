import type { Job } from './api';
import { calendarLinksForJob } from './calendar';

export type MailInspector = {
  name: string;
  email?: string | null;
  employeeNo?: string;
};

function uniqueEmails(inspectors: MailInspector[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const i of inspectors) {
    const e = i.email?.trim();
    if (!e) continue;
    const key = e.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(e);
  }
  return out;
}

/**
 * mailto encoding: do NOT use URLSearchParams — it turns spaces into "+" which
 * Classic Outlook shows literally. encodeURIComponent uses %20 (Outlook-safe).
 * Recipients joined with ";" (Outlook preference over commas).
 */
export function buildAssignMailto(job: Job, inspectors: MailInspector | MailInspector[]): string | null {
  const list = Array.isArray(inspectors) ? inspectors : [inspectors];
  const emails = uniqueEmails(list);
  if (emails.length === 0) return null;

  const start = job.startDate.slice(0, 10);
  const end = job.endDate.slice(0, 10);
  const withEmail = list.filter((i) => i.email?.trim());
  const greeting = withEmail.length === 1 ? `Dear ${withEmail[0].name},` : 'Dear team,';

  const rosterLines =
    list.length > 1
      ? [
          '',
          'Assigned team:',
          ...list.map((i) => {
            const mail = i.email?.trim() || 'no email on file';
            const emp = i.employeeNo ? ` (${i.employeeNo})` : '';
            return `- ${i.name}${emp}: ${mail}`;
          }),
        ]
      : list[0]?.employeeNo
        ? [`Your employee no: ${list[0].employeeNo}`]
        : [];

  // ASCII hyphen — avoid fancy dashes that some Outlook builds mishandle
  const subject =
    list.length > 1
      ? `Inspection assignment - ${job.ref} (team)`
      : `Inspection assignment - ${job.ref}`;

  const cal = calendarLinksForJob({
    ref: job.ref,
    title: job.title,
    clientName: job.client.name,
    departmentName: job.department.name,
    location: job.location,
    startDate: start,
    endDate: end,
    jobTypeName: job.jobType?.name,
  });

  const body = [
    greeting,
    '',
    list.length > 1
      ? 'You have been assigned to the following inspection job as a team.'
      : 'You have been assigned to the following inspection job.',
    '',
    `Job ref: ${job.ref}`,
    `Title: ${job.title}`,
    `Client: ${job.client.name}`,
    `Department: ${job.department.name}`,
    job.jobType?.name ? `Job type: ${job.jobType.name}` : null,
    `Dates: ${start} to ${end}`,
    job.location?.trim() ? `Location: ${job.location.trim()}` : null,
    ...rosterLines,
    '',
    'ADD TO CALENDAR:',
    `Google Calendar: ${cal.google}`,
    `Outlook: ${cal.outlook}`,
    '',
    'Please prepare your timesheet and submit it to your Coordinator.',
    '',
    'Thank you,',
  ]
    .filter((x): x is string => Boolean(x))
    .join('\r\n');

  const to = emails.join(';');
  return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function assigneesMissingEmail(inspectors: MailInspector[]): MailInspector[] {
  return inspectors.filter((i) => !i.email?.trim());
}

/** Open the system mail client; returns false if no URL. */
export function openAssignMailto(href: string | null): boolean {
  if (!href) return false;
  // Prefer navigation over <a> click so default mailto handler (Outlook) is invoked reliably
  window.location.href = href;
  return true;
}
