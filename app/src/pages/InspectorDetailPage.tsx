import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  api,
  type Certification,
  type Department,
  type InspectorDetail,
  type InspectorCert,
} from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useOptionalDepartment } from '../context/DepartmentContext';
import { formatMoney } from '../lib/money';

function certBadgeClass(status: string) {
  if (status === 'Valid') return 'bg-teal/10 text-teal';
  if (status === 'ExpiringSoon') return 'bg-amber-100 text-amber-800';
  if (status === 'Expired') return 'bg-red-100 text-red-700';
  return 'bg-slate-100 text-slate-600';
}

function toDateOnly(value: string) {
  return value.slice(0, 10);
}

/** Job still open and past planned end (not about a single day's hours). */
function isJobCurrentlyOverdue(job: { endDate?: string; status?: string; completedAt?: string | null }) {
  if (!job.endDate) return false;
  if (job.completedAt) return false;
  if (job.status && !['Active', 'PendingAcceptance', 'Proposed'].includes(job.status)) return false;
  const today = toDateOnly(new Date().toISOString());
  return today > toDateOnly(job.endDate);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function InspectorDetailsEditor({
  inspector,
  onSaved,
  onCancel,
}: {
  inspector: InspectorDetail;
  onSaved: () => Promise<unknown>;
  onCancel: () => void;
}) {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [form, setForm] = useState({
    name: inspector.name,
    email: inspector.email ?? '',
    jobTitle: inspector.jobTitle ?? '',
    departmentId: String(inspector.department.id),
    baseLocation: inspector.baseLocation ?? '',
    hireDate: inspector.hireDate ? inspector.hireDate.slice(0, 10) : '',
    highestQualification: inspector.highestQualification ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.departments().then(setDepartments).catch(() => setDepartments([]));
  }, []);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) return setError('Name is required.');
    if (form.email.trim() && !EMAIL_RE.test(form.email.trim())) return setError('Enter a valid email or leave it blank.');
    setSaving(true);
    try {
      await api.updateInspector(inspector.id, {
        name: form.name.trim(),
        email: form.email.trim() || null,
        jobTitle: form.jobTitle.trim() || null,
        departmentId: Number(form.departmentId),
        baseLocation: form.baseLocation.trim() || null,
        hireDate: form.hireDate || null,
        highestQualification: form.highestQualification.trim() || null,
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save details');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="mt-6 rounded-lg border border-teal/30 p-4 space-y-3">
      <h3 className="text-sm font-semibold text-navy">Edit details · {inspector.employeeNo}</h3>
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="label">Full name</span>
          <input className="input" value={form.name} onChange={set('name')} required />
        </label>
        <label className="text-sm">
          <span className="label">Email</span>
          <input className="input" type="email" value={form.email} onChange={set('email')} placeholder="name@applus.com" />
        </label>
        <label className="text-sm">
          <span className="label">Job title</span>
          <input className="input" value={form.jobTitle} onChange={set('jobTitle')} />
        </label>
        <label className="text-sm">
          <span className="label">Department</span>
          <select className="input" value={form.departmentId} onChange={set('departmentId')}>
            {(departments.length ? departments : [inspector.department]).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="label">Base location</span>
          <input className="input" value={form.baseLocation} onChange={set('baseLocation')} />
        </label>
        <label className="text-sm">
          <span className="label">Hire date</span>
          <input className="input" type="date" value={form.hireDate} onChange={set('hireDate')} />
        </label>
        <label className="text-sm">
          <span className="label">Highest qualification</span>
          <input
            className="input"
            value={form.highestQualification}
            onChange={set('highestQualification')}
            placeholder="e.g. Diploma, Graduate"
          />
        </label>
      </div>
      <p className="text-xs text-slate-500">
        Employee number can't be changed here. Status, QE approval and certificates are edited below.
      </p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn-primary text-sm" disabled={saving}>
          {saving ? 'Saving…' : 'Save details'}
        </button>
        <button type="button" className="btn-secondary text-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function statusLabel(status: string) {
  if (status === 'ExpiringSoon') return 'Expiring soon';
  return status;
}

function CertRow({
  cert,
  canManage,
  onEdit,
  onRemove,
  saving,
}: {
  cert: InspectorCert;
  canManage: boolean;
  onEdit: () => void;
  onRemove: () => void;
  saving: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-lg border border-slate-100 overflow-hidden">
      <button
        type="button"
        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-slate-50"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <div className="min-w-0 flex items-center gap-2">
          <span className="font-mono text-sm font-semibold text-navy">{cert.certification.code}</span>
          <span className={`badge shrink-0 ${certBadgeClass(cert.status)}`}>{statusLabel(cert.status)}</span>
        </div>
        <span className="text-xs text-slate-400 shrink-0">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <div className="px-3 pb-3 pt-0 border-t border-slate-50 space-y-2">
          <p className="text-sm text-slate-600 mt-2">{cert.certification.name}</p>
          <p className="text-xs text-slate-500">
            Issued {cert.issuedOn.slice(0, 10)} · Expires {cert.expiresOn.slice(0, 10)}
            {cert.certification.issuer ? ` · ${cert.certification.issuer}` : ''}
          </p>
          {canManage && (
            <div className="flex gap-2">
              <button type="button" className="btn-secondary text-xs" onClick={onEdit}>
                Edit dates
              </button>
              <button
                type="button"
                className="text-xs text-red-600 hover:underline"
                onClick={onRemove}
                disabled={saving}
              >
                Remove
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function InspectorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const deptCtx = useOptionalDepartment();
  const canManageCerts = ['Coordinator', 'Manager', 'Admin'].includes(user?.role ?? '');
  const isAdminUser = user?.role === 'Admin';
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [inspector, setInspector] = useState<InspectorDetail | null>(null);
  const [catalog, setCatalog] = useState<Certification[]>([]);
  const [certError, setCertError] = useState('');
  const [savingCert, setSavingCert] = useState(false);
  const [editingCertId, setEditingCertId] = useState<number | null>(null);
  const [costForm, setCostForm] = useState({ dailyCostUsd: '' });
  const [costError, setCostError] = useState('');
  const [savingCost, setSavingCost] = useState(false);
  const [qeBusy, setQeBusy] = useState(false);
  const [qeError, setQeError] = useState('');
  const [editingDetails, setEditingDetails] = useState(false);
  const [form, setForm] = useState({
    certificationId: '',
    issuedOn: '',
    expiresOn: '',
  });

  const load = () =>
    api.inspector(Number(id)).then((row) => {
      setInspector(row);
      setCostForm({
        dailyCostUsd: row.dailyCostUsd != null ? String(row.dailyCostUsd) : '',
      });
    }).catch(() => setInspector(null));

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!canManageCerts) return;
    api.certifications().then(setCatalog).catch(console.error);
  }, [canManageCerts]);

  if (!inspector) return <p>Loading inspector…</p>;

  const active = inspector.assignments.filter((a) =>
    ['PendingAcceptance', 'Accepted', 'Active', 'Proposed'].includes(a.status)
  );
  const history = inspector.assignments.filter(
    (a) => !['PendingAcceptance', 'Accepted', 'Active', 'Proposed'].includes(a.status)
  );

  const heldCertIds = new Set((inspector.inspectorCerts ?? []).map((c) => c.certification.id));
  const addOptions = catalog.filter((c) => !heldCertIds.has(c.id));
  const inspectorsListPath = deptCtx?.deptPath('inspectors') ?? '/inspectors';
  const jobHref = (jobId: number) => deptCtx?.deptPath(`jobs/${jobId}`) ?? `/jobs/${jobId}`;

  const resetForm = () => {
    setEditingCertId(null);
    setForm({ certificationId: '', issuedOn: '', expiresOn: '' });
    setCertError('');
  };

  const startEdit = (cert: InspectorCert) => {
    setEditingCertId(cert.id);
    setForm({
      certificationId: String(cert.certification.id),
      issuedOn: cert.issuedOn.slice(0, 10),
      expiresOn: cert.expiresOn.slice(0, 10),
    });
    setCertError('');
  };

  const saveCert = async () => {
    setCertError('');
    if (!form.issuedOn || !form.expiresOn) {
      setCertError('Issued and expiry dates are required.');
      return;
    }
    if (!editingCertId && !form.certificationId) {
      setCertError('Select a certification to add.');
      return;
    }

    setSavingCert(true);
    try {
      if (editingCertId) {
        await api.updateInspectorCert(inspector.id, editingCertId, {
          certificationId: Number(form.certificationId),
          issuedOn: form.issuedOn,
          expiresOn: form.expiresOn,
        });
      } else {
        await api.addInspectorCert(inspector.id, {
          certificationId: Number(form.certificationId),
          issuedOn: form.issuedOn,
          expiresOn: form.expiresOn,
        });
      }
      resetForm();
      await load();
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Could not save certification');
    } finally {
      setSavingCert(false);
    }
  };

  const removeCert = async (certId: number) => {
    if (!window.confirm('Remove this certification from the inspector?')) return;
    setCertError('');
    setSavingCert(true);
    try {
      await api.deleteInspectorCert(inspector.id, certId);
      if (editingCertId === certId) resetForm();
      await load();
    } catch (err) {
      setCertError(err instanceof Error ? err.message : 'Could not remove certification');
    } finally {
      setSavingCert(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <Link to={inspectorsListPath} className="text-sm text-teal">
        ← Inspectors
      </Link>

      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy">{inspector.name}</h1>
            <p className="text-sm text-slate-500 mt-1">
              {inspector.employeeNo} · {inspector.department.name}
              {inspector.jobTitle ? ` · ${inspector.jobTitle}` : ''}
              {inspector.baseLocation ? ` · ${inspector.baseLocation}` : ''}
              {inspector.highestQualification ? ` · ${inspector.highestQualification}` : ''}
            </p>
            <p className="text-sm mt-1">
              {inspector.email ? (
                <a href={`mailto:${inspector.email}`} className="text-teal hover:underline">
                  {inspector.email}
                </a>
              ) : (
                <span className="text-slate-400">No email on file</span>
              )}
              {inspector.hireDate && (
                <span className="text-slate-500"> · Hired {inspector.hireDate.slice(0, 10)}</span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {canManageCerts && !editingDetails && (
              <button type="button" className="btn-secondary text-xs" onClick={() => setEditingDetails(true)}>
                Edit details
              </button>
            )}
            {inspector.qeApproved && <span className="badge bg-teal/10 text-teal">QE approved</span>}
            <span className="badge bg-slate-100">{inspector.status}</span>
            {canManageCerts && (
              <select
                className="input text-xs py-1 w-auto"
                value={inspector.status}
                disabled={deleteBusy}
                onChange={async (e) => {
                  setDeleteError('');
                  setDeleteBusy(true);
                  try {
                    await api.updateInspector(inspector.id, { status: e.target.value });
                    await load();
                  } catch (err) {
                    setDeleteError(err instanceof Error ? err.message : 'Could not update status');
                  } finally {
                    setDeleteBusy(false);
                  }
                }}
              >
                {['Active', 'OnLeave', 'Training', 'Inactive'].map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {canManageCerts && editingDetails && (
          <InspectorDetailsEditor
            inspector={inspector}
            onCancel={() => setEditingDetails(false)}
            onSaved={async () => {
              setEditingDetails(false);
              await load();
            }}
          />
        )}

        {canManageCerts && (
          <div className="mt-6 rounded-lg border border-slate-200 p-4 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="mt-1"
                checked={Boolean(inspector.qeApproved)}
                disabled={qeBusy}
                onChange={async (e) => {
                  const next = e.target.checked;
                  setQeError('');
                  setQeBusy(true);
                  try {
                    await api.updateInspectorQeApproved(inspector.id, next);
                    await load();
                  } catch (err) {
                    setQeError(err instanceof Error ? err.message : 'Could not update QE approval');
                  } finally {
                    setQeBusy(false);
                  }
                }}
              />
              <span>
                <span className="text-sm font-medium text-navy">QE approved</span>
                <p className="text-xs text-slate-500 mt-0.5">
                  When set, this inspector is preferred for jobs that ask for a QE-approved inspector.
                </p>
              </span>
            </label>
            {qeError && <p className="text-sm text-red-600 mt-2">{qeError}</p>}
            <div className="flex flex-wrap gap-2 pt-1 border-t border-slate-100">
              <button
                type="button"
                className="btn-secondary text-xs text-amber-800 border-amber-200"
                disabled={deleteBusy || inspector.status === 'Inactive'}
                onClick={async () => {
                  if (!window.confirm(`Mark ${inspector.name} as Inactive? They leave the assignable pool.`)) return;
                  setDeleteError('');
                  setDeleteBusy(true);
                  try {
                    await api.deleteInspector(inspector.id, { soft: true });
                    await load();
                  } catch (err) {
                    setDeleteError(err instanceof Error ? err.message : 'Could not mark inactive');
                  } finally {
                    setDeleteBusy(false);
                  }
                }}
              >
                Mark inactive
              </button>
              <button
                type="button"
                className="btn-secondary text-xs text-red-700 border-red-200"
                disabled={deleteBusy}
                onClick={async () => {
                  if (
                    !window.confirm(
                      `Delete ${inspector.name}?\n\nIf they have job history they will be marked Inactive instead of removed.`
                    )
                  ) {
                    return;
                  }
                  setDeleteError('');
                  setDeleteBusy(true);
                  try {
                    const res = await api.deleteInspector(inspector.id);
                    if (res.softDeleted) {
                      await load();
                      setDeleteError(res.message ?? 'Marked Inactive (history kept).');
                    } else {
                      navigate(deptCtx?.deptPath('inspectors') ?? '/inspectors');
                    }
                  } catch (err) {
                    setDeleteError(err instanceof Error ? err.message : 'Could not delete');
                  } finally {
                    setDeleteBusy(false);
                  }
                }}
              >
                Delete inspector
              </button>
            </div>
            {deleteError && <p className="text-sm text-red-600">{deleteError}</p>}
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mt-6">
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-2xl font-bold text-navy">{inspector.stats.activeAssignments}</div>
            <div className="text-xs text-slate-500">Active assignments</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-2xl font-bold text-navy">{inspector.stats.allocatedHours}h</div>
            <div className="text-xs text-slate-500">Allocated hours</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-2xl font-bold text-navy">{inspector.yearsExperience ?? 0}</div>
            <div className="text-xs text-slate-500">Years experience</div>
          </div>
          <div className="rounded-lg bg-slate-50 p-3">
            <div className="text-2xl font-bold text-navy">{inspector.weeklyCapacityHrs ?? 40}h</div>
            <div className="text-xs text-slate-500">Weekly capacity</div>
          </div>
          {isAdminUser && (
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-2xl font-bold text-navy">{formatMoney(inspector.dailyCostUsd)}</div>
              <div className="text-xs text-slate-500">Daily CTC (QAR) · Admin only</div>
            </div>
          )}
        </div>

        {isAdminUser && (
          <div className="mt-6 pt-4 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-semibold text-navy">Update daily CTC</h3>
            <p className="text-xs text-slate-500">
              Employee cost, Admin only. The client billable rate is set on the job type.
            </p>
            <div className="grid gap-3 max-w-xs">
              <div>
                <label className="text-xs text-slate-500">Daily CTC (QAR)</label>
                <input
                  className="input mt-1"
                  type="number"
                  min="0"
                  value={costForm.dailyCostUsd}
                  onChange={(e) => setCostForm({ dailyCostUsd: e.target.value })}
                />
              </div>
            </div>
            {costError && <p className="text-sm text-red-600">{costError}</p>}
            <button
              type="button"
              className="btn-primary text-sm"
              disabled={savingCost}
              onClick={async () => {
                setCostError('');
                const dailyCostUsd = Number(costForm.dailyCostUsd);
                if (costForm.dailyCostUsd.trim() === '' || !Number.isFinite(dailyCostUsd)) {
                  setCostError('Enter a valid CTC amount (QAR).');
                  return;
                }
                setSavingCost(true);
                try {
                  await api.updateInspectorCosts(inspector.id, { dailyCostUsd });
                  await load();
                } catch (err) {
                  setCostError(err instanceof Error ? err.message : 'Could not save CTC');
                } finally {
                  setSavingCost(false);
                }
              }}
            >
              {savingCost ? 'Saving…' : 'Save CTC'}
            </button>
          </div>
        )}
      </div>

      {/* Active jobs first */}
      <div className="card p-6">
        <h2 className="font-semibold text-navy mb-1">Active jobs</h2>
        <p className="text-xs text-slate-500 mb-4">Open assignments — click a job to open it.</p>
        {active.length === 0 ? (
          <p className="text-sm text-slate-500">No active assignments.</p>
        ) : (
          <div className="space-y-3">
            {active.map((a) => {
              const overdue = isJobCurrentlyOverdue(a.job);
              return (
                <Link
                  key={a.id}
                  to={jobHref(a.job.id)}
                  className={`block rounded-lg border p-4 transition-colors ${
                    overdue ? 'border-red-200 hover:border-red-300' : 'border-slate-100 hover:border-teal/40'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="font-medium text-navy">
                      {a.job.ref} — {a.job.title}
                    </div>
                    {overdue && (
                      <span className="badge bg-red-100 text-red-700" title="Past planned end date">
                        Overdue
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-slate-500 mt-1">
                    {a.job.client.name} · {a.status}
                    {a.job.endDate ? ` · planned end ${a.job.endDate.slice(0, 10)}` : ''}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Assignment history (covers past — drops separate Recent activity) */}
      <div className="card p-6">
        <h2 className="font-semibold text-navy mb-4">Assignment history</h2>
        {history.length === 0 && active.length === 0 ? (
          <p className="text-sm text-slate-500">No assignments yet.</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-500">No closed or cancelled assignments yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs uppercase text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="py-2 pr-3">Job</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Hours</th>
                </tr>
              </thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id} className="border-b border-slate-50">
                    <td className="py-2 pr-3">
                      <Link to={jobHref(a.job.id)} className="text-teal hover:underline">
                        {a.job.ref}
                      </Link>
                    </td>
                    <td className="py-2 pr-3">{a.job.client.name}</td>
                    <td className="py-2 pr-3">
                      <span className="badge bg-slate-100">{a.status}</span>
                    </td>
                    <td className="py-2">{a.allocatedHours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Leave then certificates lower */}
      <div className="card p-6">
        <h2 className="font-semibold text-navy mb-4">Leave</h2>
        {inspector.leaveRequests.length === 0 ? (
          <p className="text-sm text-slate-500">No leave recorded.</p>
        ) : (
          <div className="space-y-2">
            {inspector.leaveRequests.map((l) => (
              <div key={l.id} className="text-sm py-2 border-b border-slate-50 last:border-0">
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{l.type}</span>
                  <span className="text-slate-500 text-xs">
                    {l.startDate.slice(0, 10)} — {l.endDate.slice(0, 10)}
                  </span>
                </div>
                {l.reason && <div className="text-slate-500 text-xs mt-1">{l.reason}</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card p-6 space-y-4">
        <div>
          <h2 className="font-semibold text-navy">Certificates</h2>
          <p className="text-xs text-slate-500 mt-1">
            Compact list — expand a row for dates and actions. Validity from expiry (≤90 days = expiring soon).
          </p>
        </div>

        {(inspector.inspectorCerts ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">No certifications on file.</p>
        ) : (
          <div className="space-y-2">
            {inspector.inspectorCerts!.map((c) => (
              <CertRow
                key={c.id}
                cert={c}
                canManage={canManageCerts}
                onEdit={() => startEdit(c)}
                onRemove={() => removeCert(c.id)}
                saving={savingCert}
              />
            ))}
          </div>
        )}

        {canManageCerts && (
          <div className="border-t border-slate-100 pt-4 space-y-3">
            <h3 className="text-sm font-semibold text-navy">
              {editingCertId ? 'Edit certification' : 'Add certification'}
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-500">Certification</label>
                <select
                  className="input mt-1"
                  value={form.certificationId}
                  disabled={Boolean(editingCertId)}
                  onChange={(e) => setForm((f) => ({ ...f, certificationId: e.target.value }))}
                >
                  <option value="">Select…</option>
                  {(editingCertId ? catalog : addOptions).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">Issued on</label>
                <input
                  type="date"
                  className="input mt-1"
                  value={form.issuedOn}
                  onChange={(e) => setForm((f) => ({ ...f, issuedOn: e.target.value }))}
                />
              </div>
              <div>
                <label className="text-xs text-slate-500">Expires on</label>
                <input
                  type="date"
                  className="input mt-1"
                  value={form.expiresOn}
                  onChange={(e) => setForm((f) => ({ ...f, expiresOn: e.target.value }))}
                />
              </div>
            </div>
            {certError && <p className="text-sm text-red-600">{certError}</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary text-sm" onClick={saveCert} disabled={savingCert}>
                {savingCert ? 'Saving…' : editingCertId ? 'Save changes' : 'Add certification'}
              </button>
              {editingCertId && (
                <button type="button" className="btn-secondary text-sm" onClick={resetForm} disabled={savingCert}>
                  Cancel
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
