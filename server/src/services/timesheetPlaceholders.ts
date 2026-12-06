import { prisma } from '../lib/prisma.js';

/** CM-056 sample placeholders — coordinators can add more in Settings. */
export const SAMPLE_PLACEHOLDERS: {
  key: string;
  label: string;
  description: string;
  sampleValue: string;
}[] = [
  { key: 'job_ref', label: 'Job ref', description: 'Job reference number', sampleValue: 'J-2026-001' },
  { key: 'job_title', label: 'Job title', description: 'Job title', sampleValue: 'EX Inspection' },
  { key: 'client_name', label: 'Client', description: 'Client name', sampleValue: 'North Oil Company' },
  { key: 'location', label: 'Location', description: 'Job location', sampleValue: 'Ras Laffan' },
  { key: 'department', label: 'Department', description: 'Department name', sampleValue: 'Rig Inspection' },
  { key: 'inspector_name', label: 'Inspector', description: 'Assigned inspector name', sampleValue: 'Aju Joseph' },
  { key: 'inspector_email', label: 'Inspector email', description: 'Inspector email', sampleValue: 'inspector@example.com' },
  { key: 'start_date', label: 'Start date', description: 'Job start (YYYY-MM-DD)', sampleValue: '2026-12-06' },
  { key: 'end_date', label: 'End date', description: 'Job end (YYYY-MM-DD)', sampleValue: '2026-12-06' },
  { key: 'log_date', label: 'Log date', description: 'Activity day for this sheet', sampleValue: '2026-12-06' },
  { key: 'hours', label: 'Hours', description: 'Logged hours (day or total)', sampleValue: '12' },
  {
    key: 'productive_hours',
    label: 'Productive hours',
    description: 'Productive hours (day or total)',
    sampleValue: '12',
  },
  { key: 'narrative', label: 'Narrative', description: 'Activity narrative / notes', sampleValue: 'Report writing' },
  { key: 'rate_basis', label: 'Rate basis', description: 'day or hourly', sampleValue: 'day' },
  { key: 'agreed_price', label: 'Agreed price', description: 'Job agreed price', sampleValue: '1241' },
  { key: 'printed_at', label: 'Printed at', description: 'Generation timestamp', sampleValue: '2026-12-06T12:00:00' },
  {
    key: 'days_summary',
    label: 'Days summary',
    description: 'Multi-day lines compacted (date: hours)',
    sampleValue: '2026-12-06: 12h',
  },
];

export async function ensureSampleTimesheetPlaceholders() {
  for (const p of SAMPLE_PLACEHOLDERS) {
    await prisma.timesheetPlaceholder.upsert({
      where: { key: p.key },
      create: {
        key: p.key,
        label: p.label,
        description: p.description,
        sampleValue: p.sampleValue,
        active: true,
      },
      update: {},
    });
  }
}

export function wrapPlaceholderKey(key: string) {
  return `{{${key}}}`;
}
