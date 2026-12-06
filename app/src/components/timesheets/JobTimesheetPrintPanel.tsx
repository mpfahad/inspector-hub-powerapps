import { useEffect, useMemo, useState } from 'react';
import { api, type TimesheetDocTemplate } from '../../lib/api';

type AssignmentLike = {
  inspector: { id: number; name: string; email?: string | null };
  status: string;
};

type Props = {
  jobId: number;
  jobRef: string;
  startDate: string;
  endDate: string;
  assignments: AssignmentLike[];
};

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadBase64(b64: string, fileName: string, mime: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  downloadBlob(new Blob([bytes], { type: mime }), fileName);
}

export function JobTimesheetPrintPanel({ jobId, jobRef, startDate, endDate, assignments }: Props) {
  const inspectors = useMemo(
    () =>
      assignments
        .filter((a) => ['Accepted', 'Active', 'PendingAcceptance', 'Complete'].includes(a.status))
        .map((a) => a.inspector),
    [assignments]
  );

  const [templates, setTemplates] = useState<TimesheetDocTemplate[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [inspectorId, setInspectorId] = useState('');
  const [fromDate, setFromDate] = useState(startDate.slice(0, 10));
  const [toDate, setToDate] = useState(endDate.slice(0, 10));
  const [mode, setMode] = useState<'single' | 'per_day'>('single');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .timesheetDocTemplates()
      .then((rows) => {
        const active = rows.filter((t) => t.active);
        setTemplates(active);
        if (active[0]) setTemplateId(String(active[0].id));
      })
      .catch(() => setTemplates([]));
  }, []);

  useEffect(() => {
    if (inspectors[0] && !inspectorId) setInspectorId(String(inspectors[0].id));
  }, [inspectors, inspectorId]);

  const payload = () => ({
    jobId,
    inspectorId: Number(inspectorId),
    templateId: Number(templateId),
    fromDate,
    toDate,
    mode,
  });

  const printDownload = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await api.fillTimesheetDoc(payload());
      if ('blob' in result) {
        downloadBlob(result.blob, result.fileName);
        setMessage(`Downloaded ${result.fileName}`);
      } else {
        for (const f of result.files) downloadBase64(f.base64, f.fileName, f.mimeType);
        setMessage(`Downloaded ${result.files.length} file(s)`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Print failed');
    } finally {
      setBusy(false);
    }
  };

  const emailMailto = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      // Download first, then open mailto (browser cannot attach binaries)
      const result = await api.fillTimesheetDoc(payload());
      if ('blob' in result) {
        downloadBlob(result.blob, result.fileName);
      } else {
        for (const f of result.files) downloadBase64(f.base64, f.fileName, f.mimeType);
      }
      const preview = await api.timesheetMailtoPreview(payload());
      const inspector = inspectors.find((i) => String(i.id) === inspectorId);
      const to = inspector?.email ? encodeURIComponent(inspector.email) : '';
      const href = `mailto:${to}?subject=${encodeURIComponent(preview.subject)}&body=${encodeURIComponent(preview.body)}`;
      window.location.href = href;
      setMessage('Files downloaded — attach them in Outlook after the email opens.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Email failed');
    } finally {
      setBusy(false);
    }
  };

  if (inspectors.length === 0) {
    return (
      <div className="card p-5">
        <h2 className="font-semibold text-navy">Job timesheet</h2>
        <p className="text-sm text-slate-500 mt-1">Assign an inspector before printing a timesheet for {jobRef}.</p>
      </div>
    );
  }

  return (
    <div className="card p-5 space-y-3">
      <div>
        <h2 className="font-semibold text-navy">Job timesheet (print / email)</h2>
        <p className="text-xs text-slate-500 mt-1">
          Fills the uploaded template for this job — only placeholder values change. Configure templates in Settings.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs block">
          Inspector
          <select className="input mt-1" value={inspectorId} onChange={(e) => setInspectorId(e.target.value)}>
            {inspectors.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs block">
          Template
          <select className="input mt-1" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.format.toUpperCase()})
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs block">
          Mode
          <select
            className="input mt-1"
            value={mode}
            onChange={(e) => setMode(e.target.value as 'single' | 'per_day')}
          >
            <option value="single">One timesheet (date range)</option>
            <option value="per_day">One timesheet per day</option>
          </select>
        </label>
        <label className="text-xs block">
          From
          <input className="input mt-1" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
        </label>
        <label className="text-xs block">
          To
          <input className="input mt-1" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy || !templateId} onClick={printDownload}>
          {busy ? 'Working…' : 'Download / print'}
        </button>
        <button type="button" className="btn-secondary" disabled={busy || !templateId} onClick={emailMailto}>
          Email (mailto)
        </button>
      </div>
      {message && <p className="text-sm text-teal-800">{message}</p>}
      {error && <p className="text-sm text-red-600">{error}</p>}
      {templates.length === 0 && (
        <p className="text-sm text-amber-800">No templates yet — add one under Settings → Timesheet templates.</p>
      )}
    </div>
  );
}
