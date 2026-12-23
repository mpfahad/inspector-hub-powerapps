import { prisma } from '../lib/prisma.js';
import { defaultHoursForJob } from './jobTypeRates.js';

const AUTO_NARRATIVE = 'Auto-logged from job schedule';

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

function addDaysYmd(iso: string, days: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function eachDateInclusive(from: string, to: string): string[] {
  if (!from || !to || from > to) return [];
  const out: string[] = [];
  let cur = from;
  let guard = 0;
  while (cur <= to && guard < 92) {
    out.push(cur);
    cur = addDaysYmd(cur, 1);
    guard += 1;
  }
  return out;
}

function roundHours(n: number) {
  return Math.round(n * 10) / 10;
}

/**
 * Hours per inspector per calendar day for auto logs.
 * Prefer job.estimatedHours spread across (job calendar days × open assignees),
 * matching New job Est. hours = defaultHours × days × inspectors.
 * Fall back to job-type default hours (else 8).
 */
export function hoursPerDayForAutoLog(job: {
  estimatedHours: number;
  startDate: Date;
  endDate: Date;
  rateBasis: string;
  jobType: { defaultHours?: number | null; dayRateUsd?: number | null; hourRateUsd?: number | null; defaultPriceUsd?: number | null } | null;
  assignments: { id: number }[];
}): number {
  const jobDays = eachDateInclusive(ymd(job.startDate), ymd(job.endDate)).length;
  const n = Math.max(1, job.assignments.length);
  const est = job.estimatedHours;
  if (est > 0 && jobDays > 0) {
    return roundHours(est / (jobDays * n));
  }
  return defaultHoursForJob(job.rateBasis, job.jobType, 8);
}

/** CM-062: on cancel, drop schedule auto-logs nobody edited (manual entries are kept). */
export async function removeUntouchedAutoLogs(jobId: number): Promise<number> {
  const res = await prisma.activityLog.deleteMany({
    where: { jobId, narrative: AUTO_NARRATIVE },
  });
  return res.count;
}

/**
 * CM-036: when a job is Active with assignees, ensure one activity row per
 * inspector per calendar day in their mob→demob window (skip days that already exist).
 * Hours follow job estimatedHours when set (CM-053). Staff can still edit/delete these rows.
 */
export async function ensureAutoActivityLogs(jobId: number): Promise<{ created: number; updated: number }> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      jobType: true,
      assignments: {
        where: { status: { in: ['Accepted', 'Active', 'PendingAcceptance'] } },
      },
    },
  });
  if (!job) return { created: 0, updated: 0 };
  const canCreate = ['Active', 'PendingAcceptance'].includes(job.status);
  const canRefresh =
    canCreate ||
    // Allow correcting auto rows after close (CM-053 backfill)
    ['Closed', 'Completed'].includes(job.status);
  if (!canRefresh) return { created: 0, updated: 0 };
  if (job.assignments.length === 0 && canCreate) return { created: 0, updated: 0 };

  // When closed, include Complete assignments so we can still refresh their auto rows
  const assignments =
    job.assignments.length > 0
      ? job.assignments
      : await prisma.assignment.findMany({
          where: { jobId, status: { in: ['Accepted', 'Active', 'PendingAcceptance', 'Complete'] } },
        });
  if (assignments.length === 0) return { created: 0, updated: 0 };

  const hoursPerDay = hoursPerDayForAutoLog({ ...job, assignments });
  // CM-054: productive defaults to 100% of hours (staff can Edit down)
  const productiveHours = hoursPerDay;
  let created = 0;
  let updated = 0;

  for (const a of assignments) {
    const start = ymd(a.mobDate ?? job.startDate);
    const end = ymd(a.demobDate ?? job.endDate);
    const days = eachDateInclusive(start, end);
    for (const day of days) {
      const existing = await prisma.activityLog.findFirst({
        where: {
          jobId,
          inspectorId: a.inspectorId,
          logDate: new Date(day + 'T12:00:00'),
        },
      });
      if (existing) {
        // Refresh only untouched auto-logs so corrected Est. hours apply
        if (
          existing.narrative === AUTO_NARRATIVE &&
          (existing.hours !== hoursPerDay || existing.productiveHours !== productiveHours)
        ) {
          await prisma.activityLog.update({
            where: { id: existing.id },
            data: { hours: hoursPerDay, productiveHours },
          });
          updated += 1;
        }
        continue;
      }

      if (!canCreate) continue;

      await prisma.activityLog.create({
        data: {
          jobId,
          inspectorId: a.inspectorId,
          logDate: new Date(day + 'T12:00:00'),
          hours: hoursPerDay,
          productiveHours,
          narrative: AUTO_NARRATIVE,
          qualityScore: 100,
        },
      });
      created += 1;
    }
  }

  return { created, updated };
}
