import { useEffect, useState } from 'react';
import { api, type Client, type Department, type JobDetail } from '../../lib/api';
import { DaysHint } from './TeamSlotsEditor';
import { LocationPicker } from './LocationPicker';
import { CoordinatesInput, coordsPayload } from './CoordinatesInput';
import { formatCoordinates } from '../../lib/coords';

const FULL_EDIT = ['Draft', 'Proposed'];
const SOFT_EDIT = ['Active', 'PendingAcceptance'];

type Props = {
  job: JobDetail;
  clients: Client[];
  departments: Department[];
  onSaved: () => void;
};

function priceSeed(job: JobDetail): string {
  if (job.agreedPriceUsd != null) return String(job.agreedPriceUsd);
  if (job.suggestedPriceUsd != null) return String(job.suggestedPriceUsd);
  return '';
}

export function JobEditPanel({ job, clients, departments, onSaved }: Props) {
  const fullEdit = FULL_EDIT.includes(job.status);
  const softEdit = SOFT_EDIT.includes(job.status);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    title: job.title,
    scope: job.scope ?? '',
    location: job.location ?? '',
    coords: formatCoordinates(job.latitude, job.longitude),
    startDate: job.startDate.slice(0, 10),
    endDate: job.endDate.slice(0, 10),
    priority: job.priority,
    estimatedHours: String(job.estimatedHours),
    agreedPriceUsd: priceSeed(job),
    clientId: String(job.client.id),
    departmentId: String(job.department.id),
    requiresQeApproval: Boolean(job.requiresQeApproval),
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm({
      title: job.title,
      scope: job.scope ?? '',
      location: job.location ?? '',
      coords: formatCoordinates(job.latitude, job.longitude),
      startDate: job.startDate.slice(0, 10),
      endDate: job.endDate.slice(0, 10),
      priority: job.priority,
      estimatedHours: String(job.estimatedHours),
      agreedPriceUsd: priceSeed(job),
      clientId: String(job.client.id),
      departmentId: String(job.department.id),
      requiresQeApproval: Boolean(job.requiresQeApproval),
    });
  }, [job]);

  if (!fullEdit && !softEdit) return null;

  const parsedPrice = (): number | null => {
    const raw = form.agreedPriceUsd.trim();
    if (raw === '') return null;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) throw new Error('Price must be a non-negative number');
    return n;
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const agreedPriceUsd = parsedPrice();
      const coords = coordsPayload(form.coords);
      if (fullEdit) {
        await api.updateJob(job.id, {
          title: form.title,
          scope: form.scope || undefined,
          location: form.location || undefined,
          ...coords,
          startDate: form.startDate,
          endDate: form.endDate,
          priority: form.priority,
          estimatedHours: Number(form.estimatedHours),
          clientId: Number(form.clientId),
          departmentId: Number(form.departmentId),
          requiresQeApproval: form.requiresQeApproval,
          agreedPriceUsd,
        });
      } else {
        await api.updateJob(job.id, {
          title: form.title,
          scope: form.scope || undefined,
          location: form.location || undefined,
          ...coords,
          endDate: form.endDate,
          priority: form.priority,
          estimatedHours: Number(form.estimatedHours),
          agreedPriceUsd,
        });
      }
      setOpen(false);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button type="button" className="btn-secondary text-sm" onClick={() => setOpen(true)}>
        Edit job details
      </button>
    );
  }

  return (
    <div className="card p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-navy">Edit job</h2>
          {softEdit && !fullEdit && (
            <p className="text-xs text-slate-500 mt-0.5">
              Active job — soft fields only (client, department, and start date stay locked).
            </p>
          )}
        </div>
        <button type="button" className="text-sm text-slate-500 hover:text-navy" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="text-xs text-slate-500">Title</label>
          <input className="input mt-1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </div>
        {fullEdit && (
          <>
            <div>
              <label className="text-xs text-slate-500">Client</label>
              <select
                className="input mt-1"
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Department</label>
              <select
                className="input mt-1"
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        {fullEdit ? (
          <div>
            <label className="text-xs text-slate-500">Start date</label>
            <input
              className="input mt-1"
              type="date"
              value={form.startDate}
              onChange={(e) => setForm({ ...form, startDate: e.target.value })}
            />
          </div>
        ) : (
          <div>
            <label className="text-xs text-slate-500">Start date</label>
            <input className="input mt-1 bg-slate-50 text-slate-500" type="date" value={form.startDate} disabled />
          </div>
        )}
        <div>
          <label className="text-xs text-slate-500">End date</label>
          <input
            className="input mt-1"
            type="date"
            value={form.endDate}
            onChange={(e) => setForm({ ...form, endDate: e.target.value })}
          />
          <DaysHint start={form.startDate} end={form.endDate} />
        </div>
        <div>
          <label className="text-xs text-slate-500">Priority</label>
          <select
            className="input mt-1"
            value={form.priority}
            onChange={(e) => setForm({ ...form, priority: e.target.value })}
          >
            {['Low', 'Normal', 'High', 'Urgent'].map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-500">Estimated hours</label>
          <input
            className="input mt-1"
            value={form.estimatedHours}
            onChange={(e) => setForm({ ...form, estimatedHours: e.target.value })}
          />
        </div>
        <div>
          <label className="text-xs text-slate-500">Price (QAR)</label>
          <input
            className="input mt-1"
            type="number"
            min="0"
            step="1"
            value={form.agreedPriceUsd}
            onChange={(e) => setForm({ ...form, agreedPriceUsd: e.target.value })}
            placeholder="Job price"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs text-slate-500">Location</label>
          <LocationPicker value={form.location} onChange={(location) => setForm((f) => ({ ...f, location }))} />
        </div>
        <div className="sm:col-span-2">
          <label className="text-xs text-slate-500">Site coordinates (optional)</label>
          <CoordinatesInput
            value={form.coords}
            onChange={(coords) => setForm((f) => ({ ...f, coords }))}
            hint="Leave blank to pin the job at the selected location."
          />
        </div>
        {fullEdit && (
          <div className="sm:col-span-2">
            <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-slate-200 p-3">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.requiresQeApproval}
                onChange={(e) => setForm({ ...form, requiresQeApproval: e.target.checked })}
              />
              <span>
                <span className="text-sm font-medium text-navy">Prefers QE-approved inspector</span>
                <p className="text-xs text-slate-500 mt-0.5">
                  Non–QE staff stay selectable with a warning override at assign time.
                </p>
              </span>
            </label>
          </div>
        )}
        <div className="sm:col-span-2">
          <label className="text-xs text-slate-500">Scope</label>
          <textarea
            className="input mt-1"
            rows={3}
            value={form.scope}
            onChange={(e) => setForm({ ...form, scope: e.target.value })}
          />
        </div>
      </div>
      <button type="button" className="btn-primary" disabled={saving} onClick={save}>
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </div>
  );
}
