import fs from 'node:fs';
import path from 'node:path';

/** Root for uploaded templates / invoice imports (override with IRPPMS_DOCUMENTS_DIR). */
export function documentsRoot() {
  const fromEnv = process.env.IRPPMS_DOCUMENTS_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.resolve(process.cwd(), 'documents');
}

export function ensureDocumentsSubdir(...parts: string[]) {
  const dir = path.join(documentsRoot(), ...parts);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function safeStoredName(original: string, prefix: string) {
  const base = path.basename(original).replace(/[^\w.\-]+/g, '_').slice(0, 120);
  return `${prefix}-${Date.now()}-${base}`;
}
