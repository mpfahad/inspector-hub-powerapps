import type { Job } from './api';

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

/** Build a mailto: URL for one or more assignees (all emails in To). */
export function buildAssignMailto(job: Job, inspectors: MailInspector | MailInspector[]): string | null {
  const list = Array.isArray(inspectors) ? inspectors : [inspectors];
  const emails = uniqueEmails(list);
  if (emails.length === 0) return null;

  const start = job.startDate.slice(0, 10);
  const end = job.endDate.slice(0, 10);
  const withEmail = list.filter((i) => i.email?.trim());
  const greeting =
    withEmail.length === 1
      ? `Dear ${withEmail[0].name},`
      : `Dear team,`;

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

  const subject =
    list.length > 1
      ? `Inspection assignment — ${job.ref} (team)`
      : `Inspection assignment — ${job.ref}`;

  const lines = [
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
    'Please prepare your timesheet and submit it to your Coordinator.',
    '',
    'Thank you,',
  ].filter((x): x is string => Boolean(x));

  const qs = new URLSearchParams({
    subject,
    body: lines.join('\r\n'),
  });
  // Outlook accepts comma-separated addresses in the mailto path
  return `mailto:${emails.map(encodeURIComponent).join(',')}?${qs.toString()}`;
}

export function assigneesMissingEmail(inspectors: MailInspector[]): MailInspector[] {
  return inspectors.filter((i) => !i.email?.trim());
}
