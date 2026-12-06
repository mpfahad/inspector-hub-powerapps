import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import {
  FINANCE_ROLES,
  STAFF_PLUS_FINANCE,
  assertCanAccessDepartment,
  staffDepartmentWhere,
} from '../services/authz.js';
import { applyTrackerImport, parseTrackerCsv, sampleTrackerCsv } from '../services/invoiceTracker.js';
import { recordAudit } from '../services/audit.js';
import { sendRouteError } from '../lib/httpErrors.js';
import { ensureDocumentsSubdir, safeStoredName } from '../lib/documents.js';
import { validateBody } from '../lib/validate.js';

const router = Router();
router.use(authMiddleware);

const uploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200).default('tracker.csv'),
  contentBase64: z.string().min(1),
});

router.get('/', requireRole(...STAFF_PLUS_FINANCE), async (req, res) => {
  try {
    const departmentId = req.query.departmentId ? Number(req.query.departmentId) : undefined;
    if (departmentId) assertCanAccessDepartment(req.user!, departmentId);

    const where: Record<string, unknown> = {
      status: { in: ['Closed', 'Completed', 'Active'] },
      ...staffDepartmentWhere(req.user!),
    };
    if (departmentId) where.departmentId = departmentId;

    const jobs = await prisma.job.findMany({
      where,
      include: { client: true, department: true },
      orderBy: [{ invoiceState: 'asc' }, { endDate: 'desc' }],
      take: 500,
    });

    res.json(
      jobs.map((j) => ({
        id: j.id,
        ref: j.ref,
        title: j.title,
        status: j.status,
        clientName: j.client.name,
        departmentId: j.departmentId,
        departmentName: j.department.name,
        endDate: j.endDate.toISOString().slice(0, 10),
        invoiceState: j.invoiceState,
        invoiceNo: j.invoiceNo,
        invoiceNotes: j.invoiceNotes,
        invoiceUpdatedAt: j.invoiceUpdatedAt?.toISOString() ?? null,
      }))
    );
  } catch (err) {
    sendRouteError(res, err, 'Forbidden');
  }
});

router.get('/imports', requireRole(...FINANCE_ROLES), async (_req, res) => {
  const rows = await prisma.invoiceTrackerImport.findMany({
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
  res.json(rows);
});

router.get('/sample.csv', requireRole(...FINANCE_ROLES), (_req, res) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="invoice-tracker-sample.csv"');
  res.send(sampleTrackerCsv());
});

router.post('/upload', requireRole(...FINANCE_ROLES), validateBody(uploadSchema), async (req, res) => {
  try {
    const { fileName, contentBase64 } = req.body as z.infer<typeof uploadSchema>;
    const buffer = Buffer.from(contentBase64, 'base64');
    const text = buffer.toString('utf8');
    const rows = parseTrackerCsv(text);

    const dir = ensureDocumentsSubdir('invoice-imports');
    const stored = safeStoredName(fileName, 'inv');
    fs.writeFileSync(path.join(dir, stored), buffer);

    const result = await applyTrackerImport(rows, req.user?.email, fileName);
    await recordAudit({
      userId: req.user?.id,
      action: 'invoice.tracker_upload',
      entityType: 'InvoiceTrackerImport',
      entityId: result.importId,
      payload: result,
    });
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Bad request');
  }
});

export default router;
