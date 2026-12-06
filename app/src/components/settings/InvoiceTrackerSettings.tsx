import { useEffect, useState } from 'react';
import { api, type InvoiceImportRow } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

async function fileToBase64(file: File) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function InvoiceTrackerSettings() {
  const { user } = useAuth();
  const canUpload = user?.role === 'Finance' || user?.role === 'Admin';
  const [imports, setImports] = useState<InvoiceImportRow[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!canUpload) return;
    api.invoiceImports().then(setImports).catch(() => setImports([]));
  }, [canUpload]);

  if (!canUpload) {
    return (
      <div className="settings-panel rounded-xl border border-amber-200/80 bg-white p-5">
        <h2 className="font-semibold text-navy">Invoice tracker</h2>
        <p className="text-sm text-slate-500 mt-1">
          Only the <strong>Finance</strong> role (or Admin) can upload the accounts tracker. View status per department
          under Invoicing.
        </p>
      </div>
    );
  }

  const upload = async () => {
    if (!file) {
      setErr('Choose a CSV file');
      return;
    }
    setErr('');
    setMsg('');
    try {
      const contentBase64 = await fileToBase64(file);
      const result = await api.uploadInvoiceTracker({ fileName: file.name, contentBase64 });
      setMsg(
        `Matched ${result.matched}/${result.rowCount}. Closed unmarked → NotInvoiced: ${result.closedMarkedNotInvoiced}.` +
          (result.unknownRefs.length ? ` Unknown: ${result.unknownRefs.join(', ')}` : '')
      );
      setFile(null);
      api.invoiceImports().then(setImports);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    }
  };

  return (
    <div className="settings-panel rounded-xl border border-amber-200/80 bg-white p-5 space-y-4">
      <div>
        <h2 className="font-semibold text-navy">Invoice tracker (CM-046)</h2>
        <p className="text-sm text-slate-500 mt-1">
          Upload Accounts CSV with <code className="text-xs">jobRef,status</code> (optional invoiceNo, notes). Closed
          jobs not listed become NotInvoiced.
        </p>
        <a className="inline-block mt-2 text-sm text-amber-800 font-medium hover:underline" href={api.invoiceSampleCsvUrl()}>
          Download sample CSV
        </a>
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <input type="file" accept=".csv,text/csv" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <button type="button" className="btn-primary" onClick={upload}>
          Upload tracker
        </button>
      </div>
      {msg && <p className="text-sm text-teal-800">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {imports.length > 0 && (
        <ul className="text-xs space-y-1 max-h-36 overflow-y-auto">
          {imports.map((i) => (
            <li key={i.id} className="border-b border-slate-100 py-1">
              {i.createdAt.slice(0, 19)} · {i.fileName} · matched {i.matchedCount}/{i.rowCount} · {i.uploadedByEmail}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
