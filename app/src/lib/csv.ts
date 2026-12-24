/** Lightweight CSV/TSV row parser (quoted fields, comma or tab). */
export function parseDelimitedRows(text: string): string[][] {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const delim = lines[0].includes('\t') && !lines[0].includes(',') ? '\t' : ',';
  const rows: string[][] = [];

  for (const line of lines) {
    const cols: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
        continue;
      }
      if (ch === delim) {
        cols.push(cur.trim());
        cur = '';
        continue;
      }
      cur += ch;
    }
    cols.push(cur.trim());
    rows.push(cols);
  }
  return rows;
}

/** Header key used for matching: "Employee_No", "employee no" and "EmployeeNo" all become "employeeno". */
export function headerKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export type CsvRecord = { line: number; values: Map<string, string> };
export type CsvTable = { headers: string[]; records: CsvRecord[] };

/** Parse a CSV file (comma, semicolon or tab; quoted fields may contain commas and line breaks). */
export function parseCsvTable(text: string): CsvTable {
  const src = text.replace(/^\uFEFF/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = [',', ';', '\t'].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best
  );
  const rows: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  const endRow = () => {
    cells.push(cur.trim());
    if (cells.some((c) => c !== '')) rows.push({ line: rowLine, cells });
    cells = [];
    cur = '';
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        if (ch === '\n') line += 1;
        cur += ch;
      }
      continue;
    }
    if (ch === '"') inQuotes = true;
    else if (ch === delim) {
      cells.push(cur.trim());
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i += 1;
      endRow();
      line += 1;
      rowLine = line;
    } else cur += ch;
  }
  if (cur !== '' || cells.length) endRow();

  const [head, ...body] = rows;
  if (!head) return { headers: [], records: [] };
  const keys = head.cells.map(headerKey);
  return {
    headers: head.cells,
    records: body.map((r) => ({
      line: r.line,
      values: new Map(keys.map((k, i) => [k, (r.cells[i] ?? '').trim()])),
    })),
  };
}

/** First non-empty value among the given header names (any spelling / spacing). */
export function cell(record: CsvRecord, ...names: string[]) {
  for (const n of names) {
    const v = record.values.get(headerKey(n));
    if (v) return v;
  }
  return '';
}

export function hasColumn(table: CsvTable, ...names: string[]) {
  const keys = new Set(table.headers.map(headerKey));
  return names.some((n) => keys.has(headerKey(n)));
}

export function parseYesNo(value: string, fallback: boolean) {
  if (/^(yes|y|true|1|x)$/i.test(value.trim())) return true;
  if (/^(no|n|false|0)$/i.test(value.trim())) return false;
  return fallback;
}

/** Number from "2,200", "QAR 2200" etc. Blank → null; unreadable → NaN. */
export function parseAmount(value: string): number | null {
  const v = value.replace(/qar|usd|,|\s/gi, '');
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * Day-first or month-first for slash dates in this file: decided by any value that is only
 * valid one way (e.g. 22/10/2026 or 10/22/2026). Fully ambiguous files read as month-first (Excel default).
 */
export function detectDayFirst(values: string[]) {
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}$/);
    if (!m) continue;
    if (Number(m[1]) > 12) return true;
    if (Number(m[2]) > 12) return false;
  }
  return false;
}

/** YYYY-MM-DD from common spreadsheet formats; '' for blank, null when unreadable. */
export function toIsoDate(raw: string, dayFirst: boolean): string | null {
  const v = raw.trim();
  if (!v) return '';
  let y: number, mo: number, d: number;
  let m = v.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
    [d, mo] = dayFirst ? [a, b] : [b, a];
  } else if ((m = v.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[A-Za-z]*[\s-,]+(\d{2,4})$/))) {
    d = Number(m[1]);
    mo = MONTHS.indexOf(m[2].toLowerCase()) + 1;
    y = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3]);
  } else if (/^\d{5}$/.test(v)) {
    const date = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000);
    [y, mo, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
  } else {
    return null;
  }
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (mo < 1 || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || y < 1950 || y > 2100) {
    return null;
  }
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function downloadCsv(fileName: string, rows: string[][]) {
  const text = rows
    .map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(','))
    .join('\r\n');
  const blob = new Blob(['\uFEFF' + text + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function rowsSkipHeader(rows: string[][], headerHints: string[]): string[][] {
  if (rows.length === 0) return rows;
  const first = rows[0].map((c) => c.toLowerCase());
  const looksLikeHeader = headerHints.some((h) => first.some((c) => c.includes(h.toLowerCase())));
  return looksLikeHeader ? rows.slice(1) : rows;
}
