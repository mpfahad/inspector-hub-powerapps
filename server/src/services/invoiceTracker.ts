import { InvoiceState } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

const STATE_MAP: Record<string, InvoiceState> = {
  notinvoiced: 'NotInvoiced',
  'not invoiced': 'NotInvoiced',
  not_invoiced: 'NotInvoiced',
  ready: 'Ready',
  submitted: 'Submitted',
  invoiced: 'Invoiced',
  paid: 'Paid',
  onhold: 'OnHold',
  'on hold': 'OnHold',
  on_hold: 'OnHold',
  rejected: 'Rejected',
  disputed: 'Disputed',
};

export function parseInvoiceState(raw: string): InvoiceState | null {
  const key = raw.trim().toLowerCase();
  return STATE_MAP[key] ?? null;
}

export type TrackerRow = {
  jobRef: string;
  status: string;
  invoiceNo?: string;
  notes?: string;
};

/** Parse CSV text: header must include jobRef (or job_ref / ref) and status. */
export function parseTrackerCsv(text: string): TrackerRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const split = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else inQ = !inQ;
        continue;
      }
      if (ch === ',' && !inQ) {
        out.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  };

  const header = split(lines[0]).map((h) => h.toLowerCase().replace(/[\s_]+/g, ''));
  const refIdx = header.findIndex((h) => ['jobref', 'ref', 'job'].includes(h));
  const statusIdx = header.findIndex((h) => ['status', 'invoicestatus', 'state'].includes(h));
  const noIdx = header.findIndex((h) => ['invoiceno', 'invoicenumber', 'invoice#'].includes(h));
  const notesIdx = header.findIndex((h) => ['notes', 'note', 'comments'].includes(h));
  if (refIdx < 0 || statusIdx < 0) {
    throw new Error('CSV must include jobRef and status columns');
  }

  const rows: TrackerRow[] = [];
  for (const line of lines.slice(1)) {
    const cols = split(line);
    const jobRef = (cols[refIdx] ?? '').trim();
    const status = (cols[statusIdx] ?? '').trim();
    if (!jobRef) continue;
    rows.push({
      jobRef,
      status,
      invoiceNo: noIdx >= 0 ? cols[noIdx]?.trim() || undefined : undefined,
      notes: notesIdx >= 0 ? cols[notesIdx]?.trim() || undefined : undefined,
    });
  }
  return rows;
}

export function sampleTrackerCsv(): string {
  return [
    'jobRef,status,invoiceNo,notes',
    'J-2026-001,Ready,,Awaiting pack',
    'J-2026-002,Invoiced,INV-1001,Posted',
    'J-2026-003,NotInvoiced,,',
  ].join('\n');
}

/**
 * Apply tracker rows: matched jobs get file status; all Closed jobs not listed → NotInvoiced.
 */
export async function applyTrackerImport(
  rows: TrackerRow[],
  uploadedByEmail?: string,
  fileName = 'tracker.csv'
) {
  const unknownRefs: string[] = [];
  let matched = 0;
  const seenIds = new Set<number>();
  const now = new Date();

  for (const row of rows) {
    const state = parseInvoiceState(row.status);
    if (!state) {
      unknownRefs.push(`${row.jobRef} (bad status: ${row.status})`);
      continue;
    }
    const job = await prisma.job.findFirst({
      where: { ref: { equals: row.jobRef } },
      select: { id: true },
    });
    if (!job) {
      unknownRefs.push(row.jobRef);
      continue;
    }
    await prisma.job.update({
      where: { id: job.id },
      data: {
        invoiceState: state,
        invoiceNo: row.invoiceNo ?? null,
        invoiceNotes: row.notes ?? null,
        invoiceUpdatedAt: now,
      },
    });
    seenIds.add(job.id);
    matched += 1;
  }

  const closedUnlisted = await prisma.job.findMany({
    where: {
      status: { in: ['Closed', 'Completed'] },
      id: { notIn: [...seenIds] },
    },
    select: { id: true },
  });
  if (closedUnlisted.length) {
    await prisma.job.updateMany({
      where: { id: { in: closedUnlisted.map((j) => j.id) } },
      data: {
        invoiceState: 'NotInvoiced',
        invoiceUpdatedAt: now,
      },
    });
  }

  const imp = await prisma.invoiceTrackerImport.create({
    data: {
      fileName,
      uploadedByEmail,
      rowCount: rows.length,
      matchedCount: matched,
      unknownRefs: unknownRefs.length ? unknownRefs.join(', ') : null,
      notes: `Closed unlisted → NotInvoiced: ${closedUnlisted.length}`,
    },
  });

  return {
    importId: imp.id,
    matched,
    rowCount: rows.length,
    unknownRefs,
    closedMarkedNotInvoiced: closedUnlisted.length,
  };
}
