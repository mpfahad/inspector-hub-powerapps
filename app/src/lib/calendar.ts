/**
 * Calendar link helpers for job assignment emails (ported from inspector-hub PR #1).
 * Google Calendar + Outlook Web "add event" URLs. Jobs are treated as all-day when no time is set.
 */

export type CalendarEvent = {
  title: string;
  description: string;
  location: string;
  /** yyyy-mm-dd */
  startDate: string;
  /** yyyy-mm-dd inclusive end; omitted = same as start */
  endDate?: string;
};

/** Google all-day end is exclusive → add one day to inclusive end. */
function googleAllDayRange(startDate: string, endDateInclusive: string): string {
  const start = startDate.replace(/-/g, '');
  const end = new Date(`${endDateInclusive}T12:00:00`);
  end.setDate(end.getDate() + 1);
  const endStr = end.toISOString().slice(0, 10).replace(/-/g, '');
  return `${start}/${endStr}`;
}

export function generateGoogleCalendarLink(event: CalendarEvent): string {
  const endInclusive = event.endDate || event.startDate;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    details: event.description,
    location: event.location,
    dates: googleAllDayRange(event.startDate, endInclusive),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function generateOutlookCalendarLink(event: CalendarEvent): string {
  const endInclusive = event.endDate || event.startDate;
  // Outlook compose uses local datetime; all-day-ish window 08:00–17:00
  const params = new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    body: event.description,
    location: event.location,
    startdt: `${event.startDate}T08:00:00`,
    enddt: `${endInclusive}T17:00:00`,
  });
  return `https://outlook.office.com/calendar/0/deeplink/compose?${params.toString()}`;
}

export type CalendarLinks = {
  google: string;
  outlook: string;
};

export function generateCalendarLinks(event: CalendarEvent): CalendarLinks {
  return {
    google: generateGoogleCalendarLink(event),
    outlook: generateOutlookCalendarLink(event),
  };
}

export function calendarLinksForJob(job: {
  ref: string;
  title: string;
  clientName: string;
  departmentName: string;
  location?: string | null;
  startDate: string;
  endDate: string;
  jobTypeName?: string | null;
}): CalendarLinks {
  const start = job.startDate.slice(0, 10);
  const end = job.endDate.slice(0, 10);
  const location = job.location?.trim() || job.departmentName;
  const description = [
    `Job ref: ${job.ref}`,
    `Title: ${job.title}`,
    `Client: ${job.clientName}`,
    `Department: ${job.departmentName}`,
    job.jobTypeName ? `Job type: ${job.jobTypeName}` : null,
    `Dates: ${start} to ${end}`,
    '',
    'Please prepare your timesheet and submit it to your Coordinator.',
  ]
    .filter(Boolean)
    .join('\n');

  return generateCalendarLinks({
    title: `${job.ref} — ${job.title}`,
    description,
    location,
    startDate: start,
    endDate: end,
  });
}
