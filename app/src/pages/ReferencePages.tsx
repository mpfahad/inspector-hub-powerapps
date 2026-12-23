import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, type Client, type Department, type Inspector, type InspectorCert, type Job } from '../lib/api';
import { formatMoney } from '../lib/money';
import { useAuth } from '../context/AuthContext';
import { rememberDeptCode, useOptionalDepartment } from '../context/DepartmentContext';
import { openAssignments } from '../lib/jobs';
import { parseDelimitedRows, rowsSkipHeader } from '../lib/csv';

/** Seed placeholder — not a real operating department. */
function isPlaceholderDept(d: Pick<Department, 'code' | 'name'>) {
  const code = d.code.toUpperCase();
  return code === 'HOLD' || d.name.trim().toLowerCase() === 'unassigned';
}

function matchesDeptFilter(
  dept: Pick<Department, 'code' | 'name'> | null | undefined,
  filter: string
) {
  if (!filter || !dept) return !filter;
  return dept.name === filter || dept.code === filter || dept.code.toUpperCase() === filter.toUpperCase();
}

function certBadgeClass(status: string) {
  if (status === 'Valid') return 'bg-teal/10 text-teal';
  if (status === 'ExpiringSoon') return 'bg-amber-100 text-amber-800';
  if (status === 'Expired') return 'bg-red-100 text-red-700';
  return 'bg-slate-100 text-slate-600';
}

function QualificationBadges({ certs }: { certs: InspectorCert[] }) {
  if (certs.length === 0) {
    return <span className="text-xs text-slate-400">None on file</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {certs.map((c) => (
        <span
          key={c.id}
          className={`badge ${certBadgeClass(c.status)}`}
          title={`${c.certification.name} · expires ${c.expiresOn.slice(0, 10)}`}
        >
          {c.certification.code}
        </span>
      ))}
    </div>
  );
}

const emptyEmployeeForm = {
  employeeNo: '',
  name: '',
  departmentId: '',
  jobTitle: '',
  email: '',
  hireDate: '',
  baseLocation: '',
  status: 'Active',
  qeApproved: false,
};

const STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'Active', label: 'Active' },
  { value: 'OnLeave', label: 'On leave' },
  { value: 'Training', label: 'Training' },
  { value: 'Inactive', label: 'Inactive' },
] as const;

function matchesInspectorSearch(i: Inspector, q: string) {
  const hay = [
    i.name,
    i.employeeNo,
    i.jobTitle ?? '',
    i.email ?? '',
    i.department.name,
    i.department.code,
    ...(i.inspectorCerts ?? []).flatMap((c) => [c.certification.code, c.certification.name]),
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

export function InspectorsPage() {
  const { user } = useAuth();
  const isAdminUser = user?.role === 'Admin';
  const navigate = useNavigate();
  const deptCtx = useOptionalDepartment();
  /** When under /d/:code, filter is the route department — never fight the tab with a second source of truth. */
  const workspaceDept = deptCtx?.department ?? null;
  const deptFilter = workspaceDept?.name ?? workspaceDept?.code ?? '';

  const [items, setItems] = useState<Inspector[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loanJobs, setLoanJobs] = useState<Job[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [qeFilter, setQeFilter] = useState<'all' | 'yes' | 'no'>('all');
  const [form, setForm] = useState(emptyEmployeeForm);
  const [showForm, setShowForm] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [bulkText, setBulkText] = useState('');
  const [bulkResult, setBulkResult] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const operatingDepartments = useMemo(
    () => departments.filter((d) => !isPlaceholderDept(d)),
    [departments]
  );

  const load = () => api.inspectors().then(setItems).catch(() => setItems([]));
  useEffect(() => {
    load();
    api.departments().then(setDepartments).catch(() => setDepartments([]));
    api.jobsBoard().then((board) => {
      setLoanJobs(
        (board.all?.length ? board.all : [...board.columns.new, ...board.columns.active]).filter(
          (j) => j.status !== 'Cancelled'
        )
      );
    }).catch(() => setLoanJobs([]));
  }, []);

  useEffect(() => {
    if (!departments.length) return;
    const preferred =
      workspaceDept ??
      departments.find((d) => matchesDeptFilter(d, deptFilter)) ??
      departments.find((d) => d.code === 'RIGS') ??
      operatingDepartments[0] ??
      departments[0];
    setForm((f) => ({ ...f, departmentId: String(preferred.id) }));
  }, [departments, deptFilter, workspaceDept, operatingDepartments]);

  /** Switch department by changing the workspace route (updates sidebar + list together). */
  const goToDepartment = (dept: Department) => {
    if (workspaceDept && dept.id === workspaceDept.id) return;
    rememberDeptCode(dept.code);
    navigate(`/d/${dept.code}/inspectors`);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (deptFilter && !matchesDeptFilter(i.department, deptFilter)) return false;
      if (statusFilter && i.status !== statusFilter) return false;
      if (qeFilter === 'yes' && !i.qeApproved) return false;
      if (qeFilter === 'no' && i.qeApproved) return false;
      if (q && !matchesInspectorSearch(i, q)) return false;
      return true;
    });
  }, [items, deptFilter, statusFilter, qeFilter, search]);

  /** Open (in-progress) jobs per inspector — for list column + loan markers. */
  const activeJobsByInspector = useMemo(() => {
    const map = new Map<number, { id: number; ref: string; title: string; status: string; deptCode: string }[]>();
    const live = loanJobs.filter((j) =>
      ['Active', 'PendingAcceptance', 'Proposed'].includes(j.status)
    );
    for (const job of live) {
      for (const a of openAssignments(job)) {
        const list = map.get(a.inspector.id) ?? [];
        if (!list.some((x) => x.id === job.id)) {
          list.push({
            id: job.id,
            ref: job.ref,
            title: job.title,
            status: job.status,
            deptCode: job.department.code,
          });
        }
        map.set(a.inspector.id, list);
      }
    }
    return map;
  }, [loanJobs]);

  /** Home-dept inspectors who are assigned to a job in another department. */
  const loanedOut = useMemo(() => {
    const map = new Map<number, { jobRef: string; jobDept: string }>();
    for (const job of loanJobs) {
      for (const a of openAssignments(job)) {
        if (a.inspector.department?.id === job.department.id) continue;
        if (deptFilter && !matchesDeptFilter(a.inspector.department, deptFilter)) continue;
        map.set(a.inspector.id, { jobRef: job.ref, jobDept: job.department.name });
      }
    }
    return map;
  }, [loanJobs, deptFilter]);

  /** Other-dept inspectors currently working on this department's jobs. */
  const borrowedIn = useMemo(() => {
    if (!deptFilter) return [] as { inspector: Inspector; jobRef: string }[];
    const out: { inspector: Inspector; jobRef: string }[] = [];
    const seen = new Set<string>();
    for (const job of loanJobs) {
      if (!matchesDeptFilter(job.department, deptFilter)) continue;
      for (const a of openAssignments(job)) {
        if (!a?.inspector?.department) continue;
        if (matchesDeptFilter(a.inspector.department, deptFilter)) continue;
        const key = `${a.inspector.id}-${job.ref}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const full = items.find((i) => i.id === a.inspector.id);
        if (full) out.push({ inspector: full, jobRef: job.ref });
      }
    }
    return out;
  }, [loanJobs, deptFilter, items]);

  const grouped = useMemo(() => {
    const map = new Map<string, { id: number; name: string; code: string; rows: Inspector[] }>();
    for (const i of filtered) {
      const key = String(i.department.id);
      let bucket = map.get(key);
      if (!bucket) {
        bucket = {
          id: i.department.id,
          name: i.department.name,
          code: i.department.code,
          rows: [],
        };
        map.set(key, bucket);
      }
      bucket.rows.push(i);
    }
    for (const bucket of map.values()) {
      bucket.rows.sort((a, b) => a.name.localeCompare(b.name));
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [filtered]);

  const deptCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of items) {
      counts.set(i.department.name, (counts.get(i.department.name) ?? 0) + 1);
    }
    return counts;
  }, [items]);

  const filtersActive = Boolean(search.trim() || statusFilter || qeFilter !== 'all');

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setQeFilter('all');
  };

  const resetForm = () => {
    const preferred =
      workspaceDept ??
      departments.find((d) => matchesDeptFilter(d, deptFilter)) ??
      departments.find((d) => d.code === 'RIGS') ??
      operatingDepartments[0] ??
      departments[0];
    setForm({
      ...emptyEmployeeForm,
      departmentId: preferred ? String(preferred.id) : '',
    });
    setError('');
    setShowForm(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.employeeNo.trim() || !form.name.trim() || !form.departmentId) {
      setError('Employee number, name, and department are required.');
      return;
    }
    setSaving(true);
    try {
      await api.createInspector({
        employeeNo: form.employeeNo.trim(),
        name: form.name.trim(),
        departmentId: Number(form.departmentId),
        jobTitle: form.jobTitle.trim() || null,
        email: form.email.trim() || null,
        hireDate: form.hireDate || null,
        baseLocation: form.baseLocation.trim() || null,
        status: form.status,
        qeApproved: form.qeApproved,
      });
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add employee');
    } finally {
      setSaving(false);
    }
  };

  const runBulkImport = async () => {
    setError('');
    setBulkResult('');
    const rows = rowsSkipHeader(parseDelimitedRows(bulkText), [
      'employee',
      'name',
      'department',
    ]);
    if (rows.length === 0) {
      setError('Paste CSV rows: employeeNo, name, departmentCode, email, jobTitle, status, qeApproved');
      return;
    }
    const inspectors = rows.map((r) => ({
      employeeNo: r[0] ?? '',
      name: r[1] ?? '',
      departmentCode: r[2] ?? '',
      email: r[3] || null,
      jobTitle: r[4] || null,
      status: (r[5] as 'Active') || 'Active',
      qeApproved: /^(yes|y|true|1)$/i.test(r[6] ?? ''),
      baseLocation: r[7] || null,
      hireDate: r[8] || null,
    }));
    setSaving(true);
    try {
      const res = await api.bulkImportInspectors({ inspectors });
      setBulkResult(
        `Created ${res.created.length}, updated ${res.updated.length}, errors ${res.errors.length}` +
          (res.errors.length
            ? `\n${res.errors.map((e) => `${e.employeeNo}: ${e.error}`).join('\n')}`
            : '')
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bulk import failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">
            Inspectors{workspaceDept ? ` · ${workspaceDept.name}` : ''}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {workspaceDept
              ? `${filtered.length} employee${filtered.length === 1 ? '' : 's'} in ${workspaceDept.name}${
                  filtersActive ? ' (filtered)' : ''
                }.`
              : filtersActive
                ? `${filtered.length} of ${items.length} employees match filters.`
                : `${items.length} employees across ${grouped.length || operatingDepartments.length} departments.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              setShowBulk((v) => !v);
              setShowForm(false);
              setBulkResult('');
            }}
          >
            {showBulk ? 'Cancel bulk' : 'Bulk upload'}
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              if (showForm) resetForm();
              else {
                setShowForm(true);
                setShowBulk(false);
              }
            }}
          >
            {showForm ? 'Cancel' : '+ New employee'}
          </button>
        </div>
      </div>

      {showBulk && (
        <div className="card p-4 space-y-3 border-teal/30">
          <h2 className="text-sm font-semibold text-navy">Bulk upload employees</h2>
          <p className="text-xs text-slate-500">
            CSV columns:{' '}
            <span className="font-mono">
              employeeNo, name, departmentCode, email, jobTitle, status, qeApproved, baseLocation, hireDate
            </span>
            . Department must already exist (e.g. <span className="font-mono">ROPE</span>,{' '}
            <span className="font-mono">NDT</span>). Upserts by employee number.
          </p>
          <textarea
            className="input font-mono text-xs min-h-[140px]"
            placeholder={
              'employeeNo,name,departmentCode,email,jobTitle,status,qeApproved\nE9001,Jane Rope,ROPE,jane@applus.com,Rope Tech,Active,No'
            }
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
          />
          <div className="flex gap-2">
            <button type="button" className="btn-primary text-sm" disabled={saving} onClick={runBulkImport}>
              {saving ? 'Importing…' : 'Import employees'}
            </button>
            <button type="button" className="btn-secondary text-sm" onClick={() => setShowBulk(false)}>
              Close
            </button>
          </div>
          {bulkResult && <pre className="text-xs text-slate-600 whitespace-pre-wrap">{bulkResult}</pre>}
        </div>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Department">
        {operatingDepartments.map((d) => {
          const count = deptCounts.get(d.name) ?? 0;
          const active = workspaceDept?.id === d.id || matchesDeptFilter(d, deptFilter);
          return (
            <button
              key={d.id}
              type="button"
              role="tab"
              aria-selected={active}
              className={`px-3 py-1.5 text-sm rounded-lg border ${
                active
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
              }`}
              onClick={() => goToDepartment(d)}
            >
              {d.name} ({count})
            </button>
          );
        })}
      </div>

      <div className="card p-4 flex flex-col lg:flex-row gap-3 lg:items-end">
        <div className="flex-1 min-w-[12rem]">
          <label className="text-xs text-slate-500">Search</label>
          <input
            type="search"
            className="input mt-1"
            placeholder="Name, employee no, title, cert…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-40">
          <label className="text-xs text-slate-500">Status</label>
          <select
            className="input mt-1"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            {STATUS_OPTIONS.map((o) => (
              <option key={o.value || 'all'} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-40">
          <label className="text-xs text-slate-500">QE approved</label>
          <select
            className="input mt-1"
            value={qeFilter}
            onChange={(e) => setQeFilter(e.target.value as 'all' | 'yes' | 'no')}
          >
            <option value="all">All</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </div>
        {filtersActive && (
          <button type="button" className="btn-secondary shrink-0" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {showForm && (
        <form onSubmit={submit} className="card p-5 space-y-4 max-w-3xl">
          <h2 className="text-sm font-semibold text-navy">Add employee</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-500">Employee no *</label>
              <input
                className="input mt-1"
                placeholder="e.g. VEQE5144"
                value={form.employeeNo}
                onChange={(e) => setForm((f) => ({ ...f, employeeNo: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Full name *</label>
              <input
                className="input mt-1"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Department *</label>
              <select
                className="input mt-1"
                value={form.departmentId}
                onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
                required
              >
                <option value="">Select…</option>
                {operatingDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Job title</label>
              <input
                className="input mt-1"
                placeholder="e.g. Electrical Compex Inspector"
                value={form.jobTitle}
                onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Email (notify / contact)</label>
              <input
                className="input mt-1"
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Engagement / hire date</label>
              <input
                className="input mt-1"
                type="date"
                value={form.hireDate}
                onChange={(e) => setForm((f) => ({ ...f, hireDate: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Base location</label>
              <input
                className="input mt-1"
                value={form.baseLocation}
                onChange={(e) => setForm((f) => ({ ...f, baseLocation: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Status</label>
              <select
                className="input mt-1"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
              >
                <option value="Active">Active</option>
                <option value="OnLeave">On leave</option>
                <option value="Training">Training</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-sm text-slate-700 pb-2">
                <input
                  type="checkbox"
                  checked={form.qeApproved}
                  onChange={(e) => setForm((f) => ({ ...f, qeApproved: e.target.checked }))}
                />
                QE approved
              </label>
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save employee'}
            </button>
            <button type="button" className="btn-secondary" onClick={resetForm} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {borrowedIn.length > 0 && (
          <div className="card overflow-hidden border-amber-200">
            <div className="px-4 py-3 bg-amber-50 border-b border-amber-100">
              <h2 className="font-semibold text-amber-950">Borrowed from other departments</h2>
              <p className="text-xs text-amber-800 mt-0.5">
                Working on this department’s jobs — utilization still counts on their home department.
              </p>
            </div>
            <ul className="divide-y divide-amber-50">
              {borrowedIn.map(({ inspector: i, jobRef }) => (
                <li key={`${i.id}-${jobRef}`} className="px-4 py-3 text-sm flex flex-wrap items-center gap-2">
                  <Link
                    to={deptCtx?.deptPath(`inspectors/${i.id}`) ?? `/inspectors/${i.id}`}
                    className="font-medium text-navy hover:text-teal"
                  >
                    {i.name}
                  </Link>
                  <span className="text-slate-400">({i.employeeNo})</span>
                  <span className="badge bg-amber-100 text-amber-900">{i.department.name}</span>
                  <span className="text-xs text-amber-800">on {jobRef}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {grouped.map((group) => (
          <div key={group.id} className="card overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-100">
              <div>
                <h2 className="font-semibold text-navy">{group.name}</h2>
                <p className="text-xs text-slate-500">{group.code}</p>
              </div>
              <span className="badge bg-white border border-slate-200 text-slate-600">
                {group.rows.length} {group.rows.length === 1 ? 'employee' : 'employees'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-white text-left text-xs uppercase text-slate-500">
                  <tr>
                    <th className="p-3">Name</th>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Job title</th>
                    {isAdminUser && <th className="p-3">CTC / day</th>}
                    <th className="p-3">QE approved</th>
                    <th className="p-3">Qualifications</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 min-w-[10rem]">Active jobs</th>
                  </tr>
                </thead>
                <tbody>
                  {group.rows.map((i) => {
                    const loan = loanedOut.get(i.id);
                    const href = deptCtx?.deptPath(`inspectors/${i.id}`) ?? `/inspectors/${i.id}`;
                    const jobs = activeJobsByInspector.get(i.id) ?? [];
                    return (
                      <tr
                        key={i.id}
                        className={`border-t border-slate-100 align-top ${loan ? 'bg-amber-50/50' : ''}`}
                      >
                        <td className="p-3 font-medium">
                          <Link to={href} className="text-navy hover:text-teal">
                            {i.name}
                          </Link>
                          {loan && (
                            <div className="text-xs text-amber-800 mt-1">
                              On loan · {loan.jobDept} · {loan.jobRef}
                            </div>
                          )}
                        </td>
                        <td className="p-3">{i.employeeNo}</td>
                        <td className="p-3 text-slate-600">{i.jobTitle || '—'}</td>
                        {isAdminUser && <td className="p-3">{formatMoney(i.dailyCostUsd)}</td>}
                        <td className="p-3">
                          {i.qeApproved ? (
                            <span className="badge bg-teal/10 text-teal">Yes</span>
                          ) : (
                            <span className="badge bg-slate-100 text-slate-500">No</span>
                          )}
                        </td>
                        <td className="p-3 max-w-md">
                          <QualificationBadges certs={i.inspectorCerts ?? []} />
                        </td>
                        <td className="p-3">
                          {loan ? (
                            <span className="badge bg-amber-100 text-amber-900">On loan</span>
                          ) : (
                            <span className="badge bg-slate-100">{i.status}</span>
                          )}
                        </td>
                        <td className="p-3">
                          {jobs.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <ul className="space-y-1">
                              {jobs.map((j) => {
                                const jobHref =
                                  deptCtx?.deptPath(`jobs/${j.id}`) ?? `/jobs/${j.id}`;
                                return (
                                  <li key={j.id}>
                                    <Link
                                      to={jobHref}
                                      className="text-teal hover:underline font-mono text-xs font-semibold"
                                      title={j.title}
                                    >
                                      {j.ref}
                                    </Link>
                                    <span className="text-[10px] text-slate-400 ml-1">
                                      {j.deptCode}
                                    </span>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ))}

        {grouped.length === 0 && (
          <div className="card p-8 text-center text-sm text-slate-500">
            No employees match these filters.
            {filtersActive && (
              <>
                {' '}
                <button type="button" className="text-teal hover:underline" onClick={clearFilters}>
                  Clear filters
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <p className="text-xs text-slate-400">
        Hover a qualification for full name and expiry. Green = valid, amber = expiring soon, red = expired.
        {isAdminUser ? ' Daily CTC is Admin-only. Billable rates are set on each job type.' : ''}
      </p>
    </div>
  );
}

const emptyClientForm = {
  name: '',
  industry: '',
  location: '',
  latitude: '',
  longitude: '',
};

export function ClientsPage() {
  const [items, setItems] = useState<Client[]>([]);
  const [form, setForm] = useState(emptyClientForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [clientSearch, setClientSearch] = useState('');

  const load = () => api.clients().then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const visibleClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) =>
      [c.name, c.industry ?? '', c.location ?? '', c.contact ?? '', c.email ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [items, clientSearch]);

  const onMap = (c: Client) => c.latitude != null && c.longitude != null;

  const resetForm = () => {
    setForm(emptyClientForm);
    setEditingId(null);
    setError('');
    setShowForm(false);
  };

  const startCreate = () => {
    setForm(emptyClientForm);
    setEditingId(null);
    setError('');
    setShowForm(true);
  };

  const startEdit = (c: Client) => {
    setForm({
      name: c.name,
      industry: c.industry ?? '',
      location: c.location ?? '',
      latitude: c.latitude != null ? String(c.latitude) : '',
      longitude: c.longitude != null ? String(c.longitude) : '',
    });
    setEditingId(c.id);
    setError('');
    setShowForm(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('Name is required.');
      return;
    }
    const lat = form.latitude.trim() === '' ? null : Number(form.latitude);
    const lng = form.longitude.trim() === '' ? null : Number(form.longitude);
    if ((lat != null && !Number.isFinite(lat)) || (lng != null && !Number.isFinite(lng))) {
      setError('Latitude and longitude must be valid numbers.');
      return;
    }
    if ((lat == null) !== (lng == null)) {
      setError('Provide both latitude and longitude, or leave both blank.');
      return;
    }
    const payload = {
      name: form.name.trim(),
      industry: form.industry.trim() || null,
      location: form.location.trim() || null,
      latitude: lat,
      longitude: lng,
    };
    setSaving(true);
    try {
      if (editingId != null) {
        await api.updateClient(editingId, payload);
      } else {
        await api.createClient(payload);
      }
      resetForm();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : editingId != null ? 'Could not update client' : 'Could not create client');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy">Clients</h1>
          <p className="text-sm text-slate-500 mt-1">
            Jobs are pinned on the map at their own job location. A client's office pin is optional — it
            shows only when "Show client offices" is ticked, and as an approximate pin for jobs without a location.
          </p>
        </div>
        <button
          type="button"
          className="btn-primary shrink-0"
          onClick={() => (showForm && editingId == null ? resetForm() : startCreate())}
        >
          {showForm && editingId == null ? 'Cancel' : '+ New client'}
        </button>
      </div>

      <input
        type="search"
        className="input max-w-md"
        placeholder="Search clients by name, industry, location…"
        value={clientSearch}
        onChange={(e) => setClientSearch(e.target.value)}
      />

      {showForm && (
        <form onSubmit={submit} className="card p-5 space-y-4 max-w-2xl">
          <h2 className="text-sm font-semibold text-navy">
            {editingId != null ? 'Edit client' : 'Add client'}
          </h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label className="text-xs text-slate-500">Name *</label>
              <input
                className="input mt-1"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Industry</label>
              <input
                className="input mt-1"
                value={form.industry}
                onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Office location (city / area)</label>
              <input
                className="input mt-1"
                placeholder="e.g. Doha, Ras Laffan, Al Khor"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Office latitude (optional)</label>
              <input
                className="input mt-1"
                type="number"
                step="any"
                value={form.latitude}
                onChange={(e) => setForm((f) => ({ ...f, latitude: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Office longitude (optional)</label>
              <input
                className="input mt-1"
                type="number"
                step="any"
                value={form.longitude}
                onChange={(e) => setForm((f) => ({ ...f, longitude: e.target.value }))}
              />
            </div>
          </div>
          <p className="text-xs text-slate-500">
            Client office / head office only. Jobs are pinned on the map at each job’s own location (one client can
            have many sites); the office is used only when a job has no location.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId != null ? 'Save changes' : 'Save client'}
            </button>
            <button type="button" className="btn-secondary" onClick={resetForm} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {visibleClients.map((c) => (
          <div key={c.id} className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold text-navy">{c.name}</div>
                <div className="text-sm text-slate-500 mt-0.5">
                  {[c.industry, c.location].filter(Boolean).join(' · ') || 'No location set'}
                </div>
              </div>
              <div className="flex flex-col items-end gap-2 shrink-0">
                {onMap(c) ? (
                  <span className="badge bg-slate-100 text-slate-600" title="Client office coordinates">
                    Office pinned
                  </span>
                ) : (
                  <span className="badge bg-slate-50 text-slate-500" title="Optional — job pins use the job location">
                    No office pin
                  </span>
                )}
                <button type="button" className="text-xs text-teal hover:underline" onClick={() => startEdit(c)}>
                  Edit
                </button>
              </div>
            </div>
            {onMap(c) && (
              <p className="text-xs text-slate-400 mt-2">
                Office: {c.latitude!.toFixed(4)}, {c.longitude!.toFixed(4)}
              </p>
            )}
          </div>
        ))}
      </div>
      {items.length === 0 && <p className="text-sm text-slate-500">No clients yet. Add one to use on jobs and the map.</p>}
      {items.length > 0 && visibleClients.length === 0 && (
        <p className="text-sm text-slate-500">No clients match “{clientSearch}”.</p>
      )}
    </div>
  );
}
