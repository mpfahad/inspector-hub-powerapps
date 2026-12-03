/**
 * Outlook "add event" link for assignment emails.
 * Keep the URL short so Classic Outlook can auto-link it in a plain-text body.
 */

export type CalendarEvent = {
  /** Keep short (e.g. job ref only) — goes into the Outlook URL */
  title: string;
  location: string;
  /** yyyy-mm-dd */
  startDate: string;
  /** yyyy-mm-dd inclusive end; omitted = same as start */
  endDate?: string;
};

/** Compact Outlook Web add-event URL (no body/details — keeps link short & clickable). */
export function generateOutlookCalendarLink(event: CalendarEvent): string {
  const endInclusive = event.endDate || event.startDate;
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    location: event.location,
    startdt: `${event.startDate}T08:00:00`,
    enddt: `${endInclusive}T17:00:00`,
  });
  return `https://outlook.office.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export function outlookCalendarLinkForJob(job: {
  ref: string;
  title: string;
  location?: string | null;
  departmentName: string;
  startDate: string;
  endDate: string;
}): string {
  const start = job.startDate.slice(0, 10);
  const end = job.endDate.slice(0, 10);
  const location = (job.location?.trim() || job.departmentName).slice(0, 80);
  // Short subject only — full details are already in the email body
  const title = `${job.ref} - ${job.title}`.slice(0, 100);
  return generateOutlookCalendarLink({
    title,
    location,
    startDate: start,
    endDate: end,
  });
}
