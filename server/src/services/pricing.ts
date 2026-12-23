import type { AssignmentStatus } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { rateForJobBasis, syncJobTypeRates } from './jobTypeRates.js';

const SAMPLE_TYPE_PRICES: Record<string, number> = {
  PVI: 4500,
  'NDT-UT': 5200,
  WELD: 3800,
  MECH: 2800,
};

const OPEN_OR_DONE_ASSIGNMENT: AssignmentStatus[] = ['Proposed', 'PendingAcceptance', 'Accepted', 'Active', 'Complete'];

function inclusiveDays(from: Date, to: Date) {
  const a = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return b < a ? 0 : Math.floor((b - a) / 86_400_000) + 1;
}

/**
 * Team total from each member's billable rate:
 * day basis → mob–demob days × rate; hourly → (Est. hours ÷ team size) × rate.
 */
export async function computeTeamPriceUsd(jobId: number): Promise<number | null> {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: { assignments: { where: { status: { in: OPEN_OR_DONE_ASSIGNMENT } } } },
  });
  if (!job || job.assignments.length === 0) return null;
  const hoursEach = job.estimatedHours / job.assignments.length;
  let total = 0;
  let priced = 0;
  for (const a of job.assignments) {
    if (a.dailyBillableUsd == null) continue;
    priced += 1;
    const qty =
      job.rateBasis === 'hourly'
        ? hoursEach
        : inclusiveDays(a.mobDate ?? job.startDate, a.demobDate ?? job.endDate);
    total += qty * a.dailyBillableUsd;
  }
  return priced > 0 ? Math.round(total * 100) / 100 : null;
}

/**
 * Keep Job Price = team total unless staff typed their own price.
 * Price counts as automatic when empty, equal to the previous team total,
 * or equal to the old single-rate default.
 */
export async function refreshAutoTeamPrice(jobId: number, previousTotal: number | null) {
  const job = await prisma.job.findUnique({ where: { id: jobId } });
  if (!job) return;
  const legacyDefault = await resolveDefaultPriceUsd(job);
  const current = job.agreedPriceUsd;
  const same = (x: number | null) => x != null && current != null && Math.abs(x - current) < 0.01;
  const isAuto = current == null || same(previousTotal) || same(legacyDefault);
  if (!isAuto) return;
  const next = await computeTeamPriceUsd(jobId);
  if (next == null || same(next)) return;
  await prisma.job.update({ where: { id: jobId }, data: { agreedPriceUsd: next } });
}

/** Commercial default from job type for this job’s rate basis (day vs hourly). */
export async function resolveDefaultPriceUsd(job: {
  jobTypeId: number | null;
  rateBasis?: string | null;
}): Promise<number | null> {
  if (!job.jobTypeId) return null;
  const type = await prisma.jobType.findUnique({ where: { id: job.jobTypeId } });
  if (!type) return null;
  return rateForJobBasis(job.rateBasis ?? 'day', type);
}

export async function getPriceChart(departmentId?: number) {
  const types = await prisma.jobType.findMany({
    where: departmentId ? { departmentId } : undefined,
    include: { department: true },
    orderBy: { name: 'asc' },
  });
  return {
    globalDefaultUsd: null as number | null,
    items: types.map((t) => {
      const synced = syncJobTypeRates(t);
      return {
        jobTypeId: t.id,
        code: t.code,
        name: t.name,
        departmentId: t.departmentId,
        departmentName: t.department.name,
        priceUsd: synced.dayRateUsd,
        dayRateUsd: synced.dayRateUsd,
        hourRateUsd: synced.hourRateUsd,
        defaultHours: synced.defaultHours,
      };
    }),
  };
}

/** Seed sample day rates onto job types that still have no price. */
export async function ensurePriceChartDefaults() {
  const types = await prisma.jobType.findMany();
  for (const type of types) {
    if (type.dayRateUsd == null && type.defaultPriceUsd == null && SAMPLE_TYPE_PRICES[type.code] != null) {
      const rates = syncJobTypeRates({ dayRateUsd: SAMPLE_TYPE_PRICES[type.code], defaultHours: 8 });
      await prisma.jobType.update({
        where: { id: type.id },
        data: rates,
      });
    } else if (type.dayRateUsd == null && type.defaultPriceUsd != null) {
      const rates = syncJobTypeRates({
        dayRateUsd: type.defaultPriceUsd,
        hourRateUsd: type.hourRateUsd,
        defaultHours: type.defaultHours ?? 8,
      });
      await prisma.jobType.update({ where: { id: type.id }, data: rates });
    }
  }
}
