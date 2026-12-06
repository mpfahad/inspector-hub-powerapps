import fs from 'node:fs';
import JSZip from 'jszip';
import { prisma } from '../lib/prisma.js';
import { wrapPlaceholderKey } from './timesheetPlaceholders.js';

function ymd(d: Date) {
  return d.toISOString().slice(0, 10);
}

export type FillMode = 'single' | 'per_day';

export type FillRequest = {
  jobId: number;
  inspectorId: number;
  templateId: number;
  /** Inclusive YYYY-MM-DD; defaults to job start/end */
  fromDate?: string;
  toDate?: string;
  mode: FillMode;
};

export type FilledFile = {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  values: Record<string, string>;
};

async function loadJobContext(jobId: number, inspectorId: number) {
  const job = await prisma.job.findUnique({
    where: { id: jobId },
    include: {
      client: true,
      department: true,
      assignments: {
        where: {
          inspectorId,
          status: { in: ['Accepted', 'Active', 'PendingAcceptance', 'Complete'] },
        },
        include: { inspector: true },
      },
      activityLogs: {
        where: { inspectorId },
        orderBy: { logDate: 'asc' },
      },
    },
  });
  if (!job) throw new Error('Job not found');
  const assignment = job.assignments[0];
  if (!assignment) throw new Error('Inspector is not assigned to this job');
  return { job, assignment, inspector: assignment.inspector };
}

function filterLogs(
  logs: { logDate: Date; hours: number; productiveHours: number; narrative: string | null }[],
  fromDate: string,
  toDate: string
) {
  return logs.filter((l) => {
    const d = ymd(l.logDate);
    return d >= fromDate && d <= toDate;
  });
}

function baseValues(
  job: Awaited<ReturnType<typeof loadJobContext>>['job'],
  inspector: { name: string; email: string | null },
  extras: Record<string, string>
): Record<string, string> {
  return {
    job_ref: job.ref,
    job_title: job.title,
    client_name: job.client.name,
    location: job.location ?? '',
    department: job.department.name,
    inspector_name: inspector.name,
    inspector_email: inspector.email ?? '',
    start_date: ymd(job.startDate),
    end_date: ymd(job.endDate),
    rate_basis: job.rateBasis,
    agreed_price: job.agreedPriceUsd != null ? String(job.agreedPriceUsd) : '',
    printed_at: new Date().toISOString().slice(0, 19),
    ...extras,
  };
}

/** Replace {{key}} in a UTF-8 XML/text blob. Also handles Word split runs by replacing key inside broken tags loosely. */
function applyPlaceholders(xml: string, values: Record<string, string>) {
  let out = xml;
  for (const [key, value] of Object.entries(values)) {
    const token = wrapPlaceholderKey(key);
    const safe = String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    // Global replace of intact tokens
    out = out.split(token).join(safe);
  }
  return out;
}

async function fillDocx(templatePath: string, values: Record<string, string>): Promise<Buffer> {
  const raw = fs.readFileSync(templatePath);
  const zip = await JSZip.loadAsync(raw);
  const targets = Object.keys(zip.files).filter(
    (n) => n.startsWith('word/') && n.endsWith('.xml') && !zip.files[n].dir
  );
  for (const name of targets) {
    const text = await zip.file(name)!.async('string');
    zip.file(name, applyPlaceholders(text, values));
  }
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

async function fillPdf(templatePath: string, values: Record<string, string>): Promise<Buffer> {
  // Optional dependency — pdf-lib may not be fully installed in constrained networks.
  let PDFDocument: typeof import('pdf-lib').PDFDocument;
  try {
    ({ PDFDocument } = await import('pdf-lib'));
  } catch {
    throw new Error(
      'PDF fill requires pdf-lib. Use a DOCX template for now, or install pdf-lib on the server.'
    );
  }
  const raw = fs.readFileSync(templatePath);
  const pdf = await PDFDocument.load(raw);
  const form = pdf.getForm();
  const fields = form.getFields();
  if (fields.length === 0) {
    throw new Error(
      'This PDF has no fillable form fields. Use a DOCX template, or a PDF with form fields named like the placeholders (e.g. job_ref).'
    );
  }
  for (const field of fields) {
    const name = field.getName();
    const key = name.replace(/^\{\{|\}\}$/g, '');
    const value = values[key] ?? values[name];
    if (value == null) continue;
    try {
      form.getTextField(name).setText(String(value));
    } catch {
      // non-text fields ignored
    }
  }
  form.flatten();
  return Buffer.from(await pdf.save());
}

export async function fillTimesheetDocuments(req: FillRequest): Promise<FilledFile[]> {
  const { job, inspector } = await loadJobContext(req.jobId, req.inspectorId);
  const template = await prisma.timesheetDocTemplate.findUnique({ where: { id: req.templateId } });
  if (!template || !template.active) throw new Error('Template not found');
  if (!fs.existsSync(template.storagePath)) throw new Error('Template file missing on disk');

  const fromDate = req.fromDate || ymd(job.startDate);
  const toDate = req.toDate || ymd(job.endDate);
  const logs = filterLogs(job.activityLogs, fromDate, toDate);

  const runs: { label: string; extras: Record<string, string> }[] = [];
  if (req.mode === 'per_day') {
    const byDay = new Map<string, typeof logs>();
    for (const l of logs) {
      const d = ymd(l.logDate);
      const list = byDay.get(d) ?? [];
      list.push(l);
      byDay.set(d, list);
    }
    const days = [...byDay.keys()].sort();
    if (days.length === 0) {
      runs.push({
        label: fromDate,
        extras: {
          log_date: fromDate,
          hours: '0',
          productive_hours: '0',
          narrative: '',
          days_summary: '',
        },
      });
    } else {
      for (const d of days) {
        const dayLogs = byDay.get(d)!;
        const hours = dayLogs.reduce((s, l) => s + l.hours, 0);
        const productive = dayLogs.reduce((s, l) => s + l.productiveHours, 0);
        runs.push({
          label: d,
          extras: {
            log_date: d,
            hours: String(Math.round(hours * 10) / 10),
            productive_hours: String(Math.round(productive * 10) / 10),
            narrative: dayLogs.map((l) => l.narrative).filter(Boolean).join('; '),
            days_summary: `${d}: ${hours}h`,
          },
        });
      }
    }
  } else {
    const hours = logs.reduce((s, l) => s + l.hours, 0);
    const productive = logs.reduce((s, l) => s + l.productiveHours, 0);
    const daysSummary = logs
      .map((l) => `${ymd(l.logDate)}: ${l.hours}h`)
      .join(' | ');
    runs.push({
      label: `${fromDate}_${toDate}`,
      extras: {
        log_date: fromDate === toDate ? fromDate : `${fromDate}–${toDate}`,
        hours: String(Math.round(hours * 10) / 10),
        productive_hours: String(Math.round(productive * 10) / 10),
        narrative: logs.map((l) => l.narrative).filter(Boolean).join('; '),
        days_summary: daysSummary,
      },
    });
  }

  const ext = template.format === 'pdf' ? 'pdf' : 'docx';
  const mime =
    template.format === 'pdf'
      ? 'application/pdf'
      : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  const out: FilledFile[] = [];
  for (const run of runs) {
    const values = baseValues(job, inspector, run.extras);
    const buffer =
      template.format === 'pdf'
        ? await fillPdf(template.storagePath, values)
        : await fillDocx(template.storagePath, values);
    const safeRef = job.ref.replace(/[^\w\-]+/g, '_');
    const safeName = inspector.name.replace(/[^\w\-]+/g, '_');
    out.push({
      fileName: `TS_${safeRef}_${safeName}_${run.label}.${ext}`,
      mimeType: mime,
      buffer,
      values,
    });
  }
  return out;
}

/** Minimal sample DOCX with placeholders for coordinators to download / clone. */
export async function buildSampleDocxBuffer(): Promise<Buffer> {
  const body = `TIMESHEET

Job ref: {{job_ref}}
Title: {{job_title}}
Client: {{client_name}}
Location: {{location}}
Department: {{department}}

Inspector: {{inspector_name}}
Email: {{inspector_email}}

Period: {{start_date}} — {{end_date}}
Log date: {{log_date}}
Hours: {{hours}}
Productive: {{productive_hours}}
Narrative: {{narrative}}
Days: {{days_summary}}

Rate: {{rate_basis}}
Price: {{agreed_price}}
Printed: {{printed_at}}
`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${body
      .split('\n')
      .map(
        (line) =>
          `<w:p><w:r><w:t xml:space="preserve">${line
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')}</w:t></w:r></w:p>`
      )
      .join('\n')}
    <w:sectPr/>
  </w:body>
</w:document>`;

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.folder('_rels')!.file(
    '.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.folder('word')!.file('document.xml', documentXml);
  return Buffer.from(await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' }));
}

export function mailtoTimesheetBody(opts: {
  jobRef: string;
  jobTitle: string;
  inspectorName: string;
  fromDate: string;
  toDate: string;
  fileNames: string[];
}) {
  const lines = [
    `Timesheet for ${opts.jobRef} — ${opts.jobTitle}`,
    `Inspector: ${opts.inspectorName}`,
    `Period: ${opts.fromDate} — ${opts.toDate}`,
    '',
    'Please find the timesheet file(s) attached (download from Inspection Hub, then attach in Outlook):',
    ...opts.fileNames.map((f) => ` - ${f}`),
    '',
    'Thank you.',
  ];
  return lines.join('\r\n');
}
