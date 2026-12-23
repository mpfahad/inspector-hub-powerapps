import type { AssignmentStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

const TEAM_STATUSES: AssignmentStatus[] = ['Proposed', 'PendingAcceptance', 'Accepted', 'Active', 'Complete'];

function inclusiveDays(from: Date, to: Date) {
  const a = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return b < a ? 0 : Math.floor((b - a) / 86_400_000) + 1;
}

/**
 * CM-067: split job Est. hours across the team by each member's days on site
 * (mob–demob), so a 64 h job with 2 inspectors allocates 32 h each, not 64 h each.
 */
export async function rebalanceAllocatedHours(jobId: number): Promise<number> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { where: { status: { in: TEAM_STATUSES } } } },
  });
  if (!job || job.assignments.length === 0) return 0;

  const days = job.assignments.map((a) =>
    inclusiveDays(a.mobDate ?? job.startDate, a.demobDate ?? job.endDate)
  );
  const totalDays = days.reduce((s, d) => s + d, 0);
  let changed = 0;
  for (let i = 0; i < job.assignments.length; i++) {
    const share = totalDays > 0 ? days[i] / totalDays : 1 / job.assignments.length;
    const hours = Math.round(job.estimatedHours * share * 10) / 10;
    const a = job.assignments[i];
    if (Math.abs(a.allocatedHours - hours) < 0.05) continue;
    await prisma.assignment.update({ where: { id: a.id }, data: { allocatedHours: hours } });
    changed += 1;
  }
  return changed;
}

/** Boot backfill for team jobs created before CM-067. */
export async function backfillAllocatedHours() {
  const jobs = await prisma.job.findMany({
    where: { status: { not: 'Cancelled' }, assignments: { some: { status: { in: TEAM_STATUSES } } } },
    select: { id: true },
  });
  let changed = 0;
  for (const j of jobs) changed += await rebalanceAllocatedHours(j.id);
  return changed;
}
