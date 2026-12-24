import { useRef, useState, type ReactNode } from 'react';
import { downloadCsv, parseCsvTable, type CsvTable } from '../../lib/csv';
import type { ImportPlan } from '../../lib/bulkImport';

export type ImportOutcome = { summary: string; errors: string[] };

type Props<T> = {
  title: string;
  /** What one item is called in messages, e.g. "employee". */
  noun: string;
  templateName: string;
  template: string[][];
  help?: ReactNode;
  importLabel: string;
  plan: (table: CsvTable) => ImportPlan<T>;
  onImport: (items: T[]) => Promise<ImportOutcome>;
  onClose: () => void;
  children?: ReactNode;
  className?: string;
};

const SHOW_PROBLEMS = 15;

function ProblemList({ title, items, tone }: { title: string; items: string[]; tone: 'amber' | 'red' }) {
  if (items.length === 0) return null;
  const color = tone === 'red' ? 'text-red-700 bg-red-50 border-red-200' : 'text-amber-800 bg-amber-50 border-amber-200';
  return (
    <div className={`rounded border px-3 py-2 text-xs space-y-1 ${color}`}>
      <p className="font-semibold">{title}</p>
      <ul className="list-disc pl-4 space-y-0.5">
        {items.slice(0, SHOW_PROBLEMS).map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      {items.length > SHOW_PROBLEMS && <p>…and {items.length - SHOW_PROBLEMS} more.</p>}
    </div>
  );
}

/** Bulk upload: download the CSV template, choose a filled-in file, check it, then import. */
export function CsvFileImport<T>({
  title,
  noun,
  templateName,
  template,
  help,
  importLabel,
  plan,
  onImport,
  onClose,
  children,
  className = 'card p-4 space-y-3 border-teal/30',
}: Props<T>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState('');
  const [checked, setChecked] = useState<ImportPlan<T> | null>(null);
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);

  const reset = () => {
    setFileName('');
    setChecked(null);
    setFileError('');
    if (inputRef.current) inputRef.current.value = '';
  };

  const chooseFile = async (file: File | undefined) => {
    reset();
    setOutcome(null);
    if (!file) return;
    setFileName(file.name);
    if (!/\.(csv|txt)$/i.test(file.name)) {
      setFileError('Please choose a .csv file. In Excel use File → Save As → "CSV UTF-8 (Comma delimited)".');
      return;
    }
    const table = parseCsvTable(await file.text());
    if (table.records.length === 0) {
      setFileError('The file has no data rows under the header row.');
      return;
    }
    setChecked(plan(table));
  };

  const runImport = async () => {
    if (!checked || checked.items.length === 0) return;
    setBusy(true);
    try {
      setOutcome(await onImport(checked.items));
      reset();
    } catch (err) {
      setOutcome({ summary: '', errors: [err instanceof Error ? err.message : 'Import failed'] });
    } finally {
      setBusy(false);
    }
  };

  const ready = checked?.items.length ?? 0;
  const plural = (n: number) => `${n} ${noun}${n === 1 ? '' : 's'}`;

  return (
    <div className={className}>
      <h2 className="text-sm font-semibold text-navy">{title}</h2>
      <ol className="text-xs text-slate-600 space-y-2 list-decimal pl-4">
        <li>
          <button
            type="button"
            className="text-teal font-medium hover:underline"
            onClick={() => downloadCsv(templateName, template)}
          >
            Download the CSV template
          </button>{' '}
          and fill it in (Excel is fine — keep the header row, save as CSV).
          {help && <div className="mt-1 text-slate-500">{help}</div>}
        </li>
        <li>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary text-sm" onClick={() => inputRef.current?.click()}>
              Choose CSV file…
            </button>
            <span className="text-slate-500">{fileName || 'No file chosen'}</span>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv,.txt"
              className="hidden"
              onChange={(e) => chooseFile(e.target.files?.[0])}
            />
          </div>
        </li>
      </ol>

      {fileError && <p className="text-xs text-red-600">{fileError}</p>}
      {checked && (
        <>
          <p className={`text-sm ${ready ? 'text-slate-700' : 'text-red-600'}`}>
            {ready ? `${plural(ready)} ready to import.` : `No ${noun}s can be imported from this file.`}
          </p>
          <ProblemList
            title={`${checked.problems.length} row${checked.problems.length === 1 ? '' : 's'} need attention (not imported):`}
            items={checked.problems}
            tone="amber"
          />
        </>
      )}

      {children}

      <div className="flex gap-2">
        <button type="button" className="btn-primary text-sm" disabled={busy || ready === 0} onClick={runImport}>
          {busy ? 'Importing…' : importLabel}
        </button>
        <button type="button" className="btn-secondary text-sm" onClick={onClose}>
          Close
        </button>
      </div>

      {outcome && (
        <div className="space-y-2">
          {outcome.summary && <p className="text-sm text-emerald-700">{outcome.summary}</p>}
          <ProblemList title="Not saved:" items={outcome.errors} tone="red" />
        </div>
      )}
    </div>
  );
}
