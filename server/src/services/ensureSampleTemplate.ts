import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../lib/prisma.js';
import { ensureDocumentsSubdir } from '../lib/documents.js';
import { buildSampleDocxBuffer } from './timesheetDocFill.js';

/** CM-056: ensure one sample DOCX template exists for coordinators. */
export async function ensureSampleTimesheetTemplate() {
  const existing = await prisma.timesheetDocTemplate.findFirst({
    where: { name: 'Sample timesheet (placeholders)' },
  });
  if (existing) return existing;

  const dir = ensureDocumentsSubdir('timesheet-templates');
  const storagePath = path.join(dir, 'sample-timesheet-placeholders.docx');
  const buf = await buildSampleDocxBuffer();
  fs.writeFileSync(storagePath, buf);

  return prisma.timesheetDocTemplate.create({
    data: {
      name: 'Sample timesheet (placeholders)',
      description:
        'Starter DOCX with {{placeholders}}. Download, restyle in Word if needed, re-upload as a named template — only placeholder values are replaced on print.',
      format: 'docx',
      fileName: 'sample-timesheet-placeholders.docx',
      storagePath,
      createdByEmail: 'system',
      active: true,
    },
  });
}
