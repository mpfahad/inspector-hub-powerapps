import type { Job } from './api';

type MailInspector = {
  name: string;
  email?: string | null;
  employeeNo?: string;
};

/** Build a mailto: URL so Outlook (or the default client) opens a pre-filled message. */
export function buildAssignMailto(job: Job, inspector: MailInspector): string | null {
  const to = inspector.email?.trim();
  if (!to) return null;

  const start = job.startDate.slice(0, 10);
  const end = job.endDate.slice(0, 10);
  const subject = `Inspection assignment — ${job.ref}`;
  const lines = [
    `Dear ${inspector.name},`,
    '',
    'You have been assigned to the following inspection job.',
    '',
    `Job ref: ${job.ref}`,
    `Title: ${job.title}`,
    `Client: ${job.client.name}`,
    `Department: ${job.department.name}`,
    job.jobType?.name ? `Job type: ${job.jobType.name}` : null,
    `Dates: ${start} to ${end}`,
    job.location?.trim() ? `Location: ${job.location.trim()}` : null,
    inspector.employeeNo ? `Your employee no: ${inspector.employeeNo}` : null,
    '',
    'Please prepare your timesheet and submit it to your Coordinator.',
    '',
    'Thank you,',
  ].filter((x): x is string => Boolean(x));

  const qs = new URLSearchParams({
    subject,
    body: lines.join('\r\n'),
  });
  return `mailto:${to}?${qs.toString()}`;
}
