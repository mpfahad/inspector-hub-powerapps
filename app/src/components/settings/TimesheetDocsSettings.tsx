import { useEffect, useState } from 'react';
import { api, type TimesheetDocTemplate, type TimesheetPlaceholder } from '../../lib/api';

async function fileToBase64(file: File) {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function TimesheetDocsSettings() {
  const [placeholders, setPlaceholders] = useState<TimesheetPlaceholder[]>([]);
  const [templates, setTemplates] = useState<TimesheetDocTemplate[]>([]);
  const [key, setKey] = useState('');
  const [label, setLabel] = useState('');
  const [tplName, setTplName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const reload = () => {
    api.timesheetPlaceholders().then(setPlaceholders).catch(() => setPlaceholders([]));
    api.timesheetDocTemplates().then(setTemplates).catch(() => setTemplates([]));
  };

  useEffect(() => {
    reload();
  }, []);

  const addPlaceholder = async () => {
    setErr('');
    try {
      await api.createTimesheetPlaceholder({ key, label });
      setKey('');
      setLabel('');
      setMsg('Placeholder added');
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed');
    }
  };

  const uploadTemplate = async () => {
    if (!file || !tplName.trim()) {
      setErr('Name and file required');
      return;
    }
    setErr('');
    try {
      const contentBase64 = await fileToBase64(file);
      await api.uploadTimesheetDocTemplate({
        name: tplName.trim(),
        fileName: file.name,
        contentBase64,
      });
      setTplName('');
      setFile(null);
      setMsg('Template uploaded');
      reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed');
    }
  };

  return (
    <div className="settings-panel rounded-xl border border-amber-200/80 bg-white p-5 space-y-6">
      <div>
        <h2 className="font-semibold text-navy">Timesheet templates (CM-056)</h2>
        <p className="text-sm text-slate-500 mt-1">
          Add placeholders, then upload DOCX/PDF files that contain <code className="text-xs">{'{{job_ref}}'}</code>{' '}
          etc. Print replaces values only — layout stays yours. Sample placeholders are seeded; download a sample DOCX
          to start.
        </p>
        <a
          className="inline-block mt-2 text-sm text-amber-800 font-medium hover:underline"
          href={api.timesheetSampleDocxUrl()}
        >
          Download sample DOCX
        </a>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-700 mb-2">Placeholders</h3>
        <div className="flex flex-wrap gap-2 mb-3">
          <input
            className="input"
            placeholder="key e.g. custom_field"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <input
            className="input"
            placeholder="Label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
          />
          <button type="button" className="btn-secondary" onClick={addPlaceholder}>
            Add
          </button>
        </div>
        <ul className="text-xs space-y-1 max-h-40 overflow-y-auto">
          {placeholders.map((p) => (
            <li key={p.id} className="flex justify-between gap-2 border-b border-slate-100 py-1">
              <span>
                <code>{'{{' + p.key + '}}'}</code> — {p.label}
              </span>
              <button
                type="button"
                className="text-red-600"
                onClick={() => api.deleteTimesheetPlaceholder(p.id).then(reload)}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-slate-700 mb-2">Named templates</h3>
        <div className="flex flex-wrap gap-2 mb-3 items-center">
          <input
            className="input"
            placeholder="Template name"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
          />
          <input
            type="file"
            accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button type="button" className="btn-primary" onClick={uploadTemplate}>
            Upload
          </button>
        </div>
        <ul className="text-sm space-y-1">
          {templates.map((t) => (
            <li key={t.id} className="flex justify-between gap-2 border-b border-slate-100 py-1.5">
              <span>
                {t.name}{' '}
                <span className="text-xs text-slate-500">
                  ({t.format.toUpperCase()} · {t.fileName})
                </span>
              </span>
              <button
                type="button"
                className="text-red-600 text-xs"
                onClick={() => api.deleteTimesheetDocTemplate(t.id).then(reload)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      </div>

      {msg && <p className="text-sm text-teal-800">{msg}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
    </div>
  );
}
