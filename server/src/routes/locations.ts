import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { STAFF_ROLES } from '../services/authz.js';
import { recordAudit } from '../services/audit.js';

/** CM-059: seed list (Qatar sites); Admin can rename, hide or add more in Settings. */
export const DEFAULT_LOCATIONS = [
  'Doha',
  'Doha Industrial Area',
  'New Industrial Area',
  'Mesaieed (MIC)',
  'Ras Laffan (RLIC)',
  'Dukhan',
  'Al Khor',
  'Ras Abu Fontas',
  'Umm Salal',
  'Zikreet',
  'Birkat Al Awamer',
  'Al Zubarah (RSSA)',
  'Halul Island',
  'Offshore',
];

export async function ensureDefaultLocations() {
  if ((await prisma.location.count()) > 0) return;
  await prisma.location.createMany({
    data: DEFAULT_LOCATIONS.map((name, i) => ({ name, sortOrder: (i + 1) * 10 })),
  });
}

function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
}

async function findByNameInsensitive(name: string) {
  const all = await prisma.location.findMany();
  return all.find((l) => l.name.toLowerCase() === name.toLowerCase()) ?? null;
}

const router = Router();
router.use(authMiddleware);

router.get('/', requireRole(...STAFF_ROLES), async (req, res) => {
  const includeInactive = req.query.all === '1' && req.user!.role === 'Admin';
  const items = await prisma.location.findMany({
    where: includeInactive ? undefined : { active: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  res.json(items);
});

/** Staff can add from the job form; an existing (case-insensitive) match is returned instead of a duplicate. */
router.post('/', requireRole(...STAFF_ROLES), async (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) {
    res.status(400).json({ error: 'Location name is required' });
    return;
  }
  const existing = await findByNameInsensitive(name);
  if (existing) {
    const item = existing.active
      ? existing
      : await prisma.location.update({ where: { id: existing.id }, data: { active: true } });
    res.json(item);
    return;
  }
  const max = await prisma.location.aggregate({ _max: { sortOrder: true } });
  const item = await prisma.location.create({
    data: { name, sortOrder: (max._max.sortOrder ?? 0) + 10 },
  });
  await recordAudit({
    userId: req.user!.id,
    action: 'location.created',
    entityType: 'Location',
    entityId: item.id,
    payload: { name },
  });
  res.status(201).json(item);
});

router.patch('/:id', requireRole('Admin'), async (req, res) => {
  const id = Number(req.params.id);
  const data: { name?: string; active?: boolean } = {};
  if (req.body?.name !== undefined) {
    const name = cleanName(req.body.name);
    if (!name) {
      res.status(400).json({ error: 'Location name is required' });
      return;
    }
    const clash = await findByNameInsensitive(name);
    if (clash && clash.id !== id) {
      res.status(409).json({ error: `"${clash.name}" already exists` });
      return;
    }
    data.name = name;
  }
  if (typeof req.body?.active === 'boolean') data.active = req.body.active;
  try {
    const item = await prisma.location.update({ where: { id }, data });
    await recordAudit({ userId: req.user!.id, action: 'location.updated', entityType: 'Location', entityId: id, payload: data });
    res.json(item);
  } catch {
    res.status(404).json({ error: 'Not found' });
  }
});

router.delete('/:id', requireRole('Admin'), async (req, res) => {
  const id = Number(req.params.id);
  try {
    const item = await prisma.location.delete({ where: { id } });
    await recordAudit({ userId: req.user!.id, action: 'location.deleted', entityType: 'Location', entityId: id, payload: { name: item.name } });
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: 'Not found' });
  }
});

export default router;
