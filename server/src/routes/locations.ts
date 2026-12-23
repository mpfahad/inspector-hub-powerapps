import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { authMiddleware, requireRole } from '../middleware/auth.js';
import { STAFF_PLUS_FINANCE } from '../services/authz.js';
import { recordAudit } from '../services/audit.js';
import { geocodeSampleLocation, type SiteLookup } from '../lib/geo.js';

/** CM-059: seed list (Qatar sites); any staff role (incl. Finance) can add, rename, hide or delete in Settings. */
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
  if ((await prisma.location.count()) === 0) {
    await prisma.location.createMany({
      data: DEFAULT_LOCATIONS.map((name, i) => {
        const geo = geocodeSampleLocation(name);
        return { name, sortOrder: (i + 1) * 10, latitude: geo?.latitude ?? null, longitude: geo?.longitude ?? null };
      }),
    });
    return;
  }
  // CM-068: give existing list entries a pin when the place name is known
  const missing = await prisma.location.findMany({ where: { OR: [{ latitude: null }, { longitude: null }] } });
  for (const l of missing) {
    const geo = geocodeSampleLocation(l.name);
    if (geo) await prisma.location.update({ where: { id: l.id }, data: geo });
  }
}

/** CM-068: site pin by location name (list entry first, then built-in Qatar names). */
export async function loadSiteLookup(): Promise<SiteLookup> {
  const rows = await prisma.location.findMany({
    where: { latitude: { not: null }, longitude: { not: null } },
    select: { name: true, latitude: true, longitude: true },
  });
  const byName = new Map(rows.map((r) => [r.name.trim().toLowerCase(), { latitude: r.latitude!, longitude: r.longitude! }]));
  return (location) => {
    if (!location) return null;
    return byName.get(location.trim().toLowerCase()) ?? geocodeSampleLocation(location);
  };
}

function cleanName(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
}

/** Both or neither; undefined = not sent. */
function parseCoords(body: Record<string, unknown> | undefined): { latitude: number | null; longitude: number | null } | undefined | 'invalid' {
  if (!body || (body.latitude === undefined && body.longitude === undefined)) return undefined;
  const blank = (v: unknown) => v === null || v === '';
  if (blank(body.latitude) && blank(body.longitude)) return { latitude: null, longitude: null };
  const lat = Number(body.latitude);
  const lng = Number(body.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return 'invalid';
  return { latitude: lat, longitude: lng };
}

async function findByNameInsensitive(name: string) {
  const all = await prisma.location.findMany();
  return all.find((l) => l.name.toLowerCase() === name.toLowerCase()) ?? null;
}

const router = Router();
router.use(authMiddleware);

router.get('/', requireRole(...STAFF_PLUS_FINANCE), async (req, res) => {
  const includeInactive = req.query.all === '1' && req.user!.role === 'Admin';
  const items = await prisma.location.findMany({
    where: includeInactive ? undefined : { active: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
  res.json(items);
});

/** Staff can add from the job form; an existing (case-insensitive) match is returned instead of a duplicate. */
router.post('/', requireRole(...STAFF_PLUS_FINANCE), async (req, res) => {
  const name = cleanName(req.body?.name);
  if (!name) {
    res.status(400).json({ error: 'Location name is required' });
    return;
  }
  const coords = parseCoords(req.body);
  if (coords === 'invalid') {
    res.status(400).json({ error: 'Coordinates must be a valid latitude and longitude' });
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
    data: {
      name,
      sortOrder: (max._max.sortOrder ?? 0) + 10,
      ...(coords ?? (geocodeSampleLocation(name) ?? {})),
    },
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

router.patch('/:id', requireRole(...STAFF_PLUS_FINANCE), async (req, res) => {
  const id = Number(req.params.id);
  const data: { name?: string; active?: boolean; latitude?: number | null; longitude?: number | null } = {};
  const coords = parseCoords(req.body);
  if (coords === 'invalid') {
    res.status(400).json({ error: 'Coordinates must be a valid latitude and longitude' });
    return;
  }
  if (coords) Object.assign(data, coords);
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

router.delete('/:id', requireRole(...STAFF_PLUS_FINANCE), async (req, res) => {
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
