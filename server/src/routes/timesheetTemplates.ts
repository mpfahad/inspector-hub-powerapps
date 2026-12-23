import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { assertCanAccessJob, STAFF_PLUS_FINANCE, STAFF_ROLES } from '../services/authz.js';
import { ensureDocumentsSubdir, safeStoredName } from '../lib/documents.js';
import { sendRouteError } from '../lib/httpErrors.js';
import { validateBody } from '../lib/validate.js';
import {
  buildSampleDocxBuffer,
  fillTimesheetDocuments,
  mailtoTimesheetBody,
} from '../services/timesheetDocFill.js';
import { ensureSampleTimesheetPlaceholders } from '../services/timesheetPlaceholders.js';

const router = Router();
router.use(authMiddleware);
router.use(requireRole(...STAFF_PLUS_FINANCE));

/** Template / placeholder changes are Coordinator, Manager, Admin only; Finance keeps read + fill. */
const canManageTemplates = requireRole(...STAFF_ROLES);

const placeholderSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-z][a-z0-9_]*$/i, 'key must be letters/numbers/underscore'),
  label: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  sampleValue: z.string().trim().max(200).optional().nullable(),
  active: z.boolean().optional(),
});

const uploadTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
  fileName: z.string().trim().min(1).max(200),
  contentBase64: z.string().min(1),
});

const fillSchema = z.object({
  jobId: z.coerce.number().int().positive(),
  inspectorId: z.coerce.number().int().positive(),
  templateId: z.coerce.number().int().positive(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
  mode: z.enum(['single', 'per_day']).default('single'),
});

router.get('/placeholders', async (_req, res) => {
  await ensureSampleTimesheetPlaceholders();
  const rows = await prisma.timesheetPlaceholder.findMany({ orderBy: { key: 'asc' } });
  res.json(rows);
});

router.post('/placeholders', canManageTemplates, validateBody(placeholderSchema), async (req, res) => {
  const body = req.body as z.infer<typeof placeholderSchema>;
  try {
    const row = await prisma.timesheetPlaceholder.create({
      data: {
        key: body.key.toLowerCase(),
        label: body.label,
        description: body.description ?? null,
        sampleValue: body.sampleValue ?? null,
        active: body.active ?? true,
      },
    });
    res.status(201).json(row);
  } catch (err) {
    sendRouteError(res, err, 'Could not create placeholder');
  }
});

router.put('/placeholders/:id', canManageTemplates, validateBody(placeholderSchema.partial()), async (req, res) => {
  const id = Number(req.params.id);
  const body = req.body as Partial<z.infer<typeof placeholderSchema>>;
  try {
    const row = await prisma.timesheetPlaceholder.update({
      where: { id },
      data: {
        ...(body.key !== undefined ? { key: body.key.toLowerCase() } : {}),
        ...(body.label !== undefined ? { label: body.label } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.sampleValue !== undefined ? { sampleValue: body.sampleValue } : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
      },
    });
    res.json(row);
  } catch (err) {
    sendRouteError(res, err, 'Could not update placeholder');
  }
});

router.delete('/placeholders/:id', canManageTemplates, async (req, res) => {
  const id = Number(req.params.id);
  await prisma.timesheetPlaceholder.delete({ where: { id } }).catch(() => null);
  res.json({ ok: true });
});

router.get('/templates', async (_req, res) => {
  const rows = await prisma.timesheetDocTemplate.findMany({ orderBy: { name: 'asc' } });
  res.json(rows.map(({ storagePath: _, ...rest }) => rest));
});

router.get('/templates/sample.docx', async (_req, res) => {
  const buf = await buildSampleDocxBuffer();
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
  res.setHeader('Content-Disposition', 'attachment; filename="timesheet-sample-placeholders.docx"');
  res.send(buf);
});

router.post('/templates', canManageTemplates, validateBody(uploadTemplateSchema), async (req, res) => {
  try {
    const body = req.body as z.infer<typeof uploadTemplateSchema>;
    const lower = body.fileName.toLowerCase();
    if (!lower.endsWith('.docx')) {
      res.status(400).json({ error: 'Only .docx templates are supported right now' });
      return;
    }
    const format = 'docx';
    const buffer = Buffer.from(body.contentBase64, 'base64');
    const dir = ensureDocumentsSubdir('timesheet-templates');
    const stored = safeStoredName(body.fileName, 'ts');
    const storagePath = path.join(dir, stored);
    fs.writeFileSync(storagePath, buffer);

    const row = await prisma.timesheetDocTemplate.create({
      data: {
        name: body.name,
        description: body.description ?? null,
        format,
        fileName: body.fileName,
        storagePath,
        createdByEmail: req.user?.email,
        active: true,
      },
    });
    const { storagePath: __, ...rest } = row;
    res.status(201).json(rest);
  } catch (err) {
    sendRouteError(res, err, 'Upload failed');
  }
});

router.patch('/templates/:id', canManageTemplates, async (req, res) => {
  const id = Number(req.params.id);
  const data: { name?: string; description?: string | null; active?: boolean } = {};
  if (req.body.name !== undefined) data.name = String(req.body.name);
  if (req.body.description !== undefined) {
    data.description = req.body.description ? String(req.body.description) : null;
  }
  if (req.body.active !== undefined) data.active = Boolean(req.body.active);
  const row = await prisma.timesheetDocTemplate.update({ where: { id }, data });
  const { storagePath: _, ...rest } = row;
  res.json(rest);
});

router.delete('/templates/:id', canManageTemplates, async (req, res) => {
  const id = Number(req.params.id);
  const row = await prisma.timesheetDocTemplate.findUnique({ where: { id } });
  if (row) {
    await prisma.timesheetDocTemplate.delete({ where: { id } });
    if (fs.existsSync(row.storagePath)) fs.unlinkSync(row.storagePath);
  }
  res.json({ ok: true });
});

router.post('/fill', validateBody(fillSchema), async (req, res) => {
  try {
    const body = req.body as z.infer<typeof fillSchema>;
    await assertCanAccessJob(body.jobId, req.user!);
    const files = await fillTimesheetDocuments(body);
    if (files.length === 1) {
      res.setHeader('Content-Type', files[0].mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${files[0].fileName}"`);
      res.send(files[0].buffer);
      return;
    }
    res.json({
      files: files.map((f) => ({
        fileName: f.fileName,
        mimeType: f.mimeType,
        base64: f.buffer.toString('base64'),
      })),
      mailtoBody: mailtoTimesheetBody({
        jobRef: files[0]?.values.job_ref ?? '',
        jobTitle: files[0]?.values.job_title ?? '',
        inspectorName: files[0]?.values.inspector_name ?? '',
        fromDate: body.fromDate ?? files[0]?.values.start_date ?? '',
        toDate: body.toDate ?? files[0]?.values.end_date ?? '',
        fileNames: files.map((f) => f.fileName),
      }),
    });
  } catch (err) {
    sendRouteError(res, err, 'Fill failed');
  }
});

router.post('/mailto-preview', validateBody(fillSchema), async (req, res) => {
  try {
    const body = req.body as z.infer<typeof fillSchema>;
    await assertCanAccessJob(body.jobId, req.user!);
    const files = await fillTimesheetDocuments(body);
    res.json({
      subject: `Timesheet ${files[0]?.values.job_ref ?? ''} — ${files[0]?.values.inspector_name ?? ''}`,
      body: mailtoTimesheetBody({
        jobRef: files[0]?.values.job_ref ?? '',
        jobTitle: files[0]?.values.job_title ?? '',
        inspectorName: files[0]?.values.inspector_name ?? '',
        fromDate: body.fromDate ?? files[0]?.values.start_date ?? '',
        toDate: body.toDate ?? files[0]?.values.end_date ?? '',
        fileNames: files.map((f) => f.fileName),
      }),
      fileNames: files.map((f) => f.fileName),
    });
  } catch (err) {
    sendRouteError(res, err, 'Preview failed');
  }
});

export default router;
