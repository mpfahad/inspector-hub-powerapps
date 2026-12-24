import type { Certification, Department } from '@prisma/client';
import { prisma } from './prisma.js';

/** Letters and digits only, upper case: "IRATA_L3", "irata-l3" and "IRATA L3" all match. */
export function looseKey(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Bulk-import department lookup by code or name (e.g. "ROPE" or "Rope Access"). */
export function departmentMatcher(depts: Department[]) {
  const map = new Map<string, Department>();
  for (const d of depts) {
    map.set(looseKey(d.code), d);
    if (!map.has(looseKey(d.name))) map.set(looseKey(d.name), d);
  }
  return (value: string) => map.get(looseKey(value)) ?? null;
}

/**
 * Find a certification by loose code, or create it. A placeholder name (same as the code)
 * is replaced when the file supplies a real name.
 */
export function certificationResolver(existing: Certification[]) {
  const map = new Map(existing.map((c) => [looseKey(c.code), c]));
  return async (code: string, name?: string | null, issuer?: string | null) => {
    const key = looseKey(code);
    const found = map.get(key);
    const cleanName = name?.trim() || null;
    const cleanIssuer = issuer?.trim() || null;
    if (found) {
      const data: { name?: string; issuer?: string } = {};
      if (cleanName && looseKey(found.name) === key) data.name = cleanName;
      if (cleanIssuer && !found.issuer) data.issuer = cleanIssuer;
      if (Object.keys(data).length === 0) return found;
      const updated = await prisma.certification.update({ where: { id: found.id }, data });
      map.set(key, updated);
      return updated;
    }
    const created = await prisma.certification.create({
      data: {
        code: code.trim().toUpperCase(),
        name: cleanName ?? code.trim().toUpperCase(),
        issuer: cleanIssuer,
        validityMonths: 60,
      },
    });
    map.set(key, created);
    return created;
  };
}
