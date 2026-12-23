import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Client, type Job, type JobType, type PlannerData } from '../../lib/api';
import { openAssignments, requiredTeamSize, statusLabel } from '../../lib/jobs';
import { defaultHoursForJob } from '../../lib/jobTypeRates';
import { DaysHint, inclusiveDays } from '../jobs/TeamSlotsEditor';
import { LocationPicker } from '../jobs/LocationPicker';

type PlannerRow = PlannerData['inspectors'][number];

type Mode = 'existing' | 'new';

const OPEN_JOB_STATUSES = ['Proposed', 'PendingAcceptance', 'Active'];

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

function newRef() {
  return `J-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`;
}

export function QuickScheduleModal({
  row,
  start,
  end,
  department,
  deptPath,
  onClose,
  onScheduled,
}: {
  row: PlannerRow;
  start: string;
  end: string;
  department: { id: number; name: string };
  deptPath: (suffix?: string) => string;
  onClose: () => void;
  onScheduled: (job: { id: number; ref: string }) => void;
}) {
  const [mode, setMode] = useState<Mode>('existing');
  const [startDate, setStartDate] = useState(start);
  const [endDate, setEndDate] = useState(end);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [jobId, setJobId] = useState<number | null>(null);
  const [leaveAck, setLeaveAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    ref: newRef(),
    title: '',
    jobTypeId: '',
    clientId: '',
    location: '',
  });

  useEffect(() => {
    setLoading(true);
    Promise.all([api.jobs(), api.clients(), api.jobTypes({ departmentId: department.id })])
      .then(([allJobs, c, types]) => {
        setJobs(
          allJobs.filter((j) => j.department?.id === department.id && OPEN_JOB_STATUSES.includes(j.status))
        );
        setClients(c);
        setJobTypes(types);
        setForm((f) => ({
          ...f,
          clientId: f.clientId || (c[0] ? String(c[0].id) : ''),
          jobTypeId: f.jobTypeId || (types[0] ? String(types[0].id) : ''),
          title: f.title || (types[0]?.name ?? ''),
        }));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load jobs'))
      .finally(() => setLoading(false));
  }, [department.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const datesValid = Boolean(startDate && endDate && endDate >= startDate);
  const days = inclusiveDays(startDate, endDate);

  const clashes = useMemo(() => {
    if (!datesValid) return { jobs: [], off: [] };
    const hits = row.allocations.filter((a) => overlaps(a.start, a.end, startDate, endDate));
    return {
      jobs: hits.filter((a) => a.kind === 'job'),
      off: hits.filter((a) => a.kind !== 'job'),
    };
  }, [row.allocations, startDate, endDate, datesValid]);

  const jobList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs
      .filter(
        (j) =>
          !q ||
          j.ref.toLowerCase().includes(q) ||
          j.title.toLowerCase().includes(q) ||
          (j.client?.name ?? '').toLowerCase().includes(q) ||
          (j.location ?? '').toLowerCase().includes(q)
      )
      .map((j) => ({
        job: j,
        fits: datesValid && overlaps(j.startDate.slice(0, 10), j.endDate.slice(0, 10), startDate, endDate),
      }))
      .sort((a, b) => Number(b.fits) - Number(a.fits) || a.job.startDate.localeCompare(b.job.startDate));
  }, [jobs, search, startDate, endDate, datesValid]);

  const selectedJob = jobs.find((j) => j.id === jobId) ?? null;
  const selectedType = jobTypes.find((t) => String(t.id) === form.jobTypeId);
  const estHours = Math.round(defaultHoursForJob(selectedType, 8) * Math.max(1, days) * 100) / 100;

  const needsLeaveAck = clashes.off.length > 0 && !leaveAck;
  const canSave =
    !busy &&
    !loading &&
    datesValid &&
    !needsLeaveAck &&
    (mode === 'existing' ? selectedJob != null : Boolean(form.title.trim() && form.clientId && form.jobTypeId));

  const save = async () => {
    setError('');
    if (!datesValid) {
      setError('End date must be on or after start date.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'existing') {
        if (!selectedJob) return;
        const team = openAssignments(selectedJob);
        await api.assignJob(selectedJob.id, row.id, {
          role: team.length === 0 ? 'Lead' : 'Member',
          mobDate: startDate,
          demobDate: endDate,
          allowOverfill: true,
        });
        onScheduled({ id: selectedJob.id, ref: selectedJob.ref });
      } else {
        const job = await api.createJob({
          ref: form.ref.trim(),
          title: form.title.trim(),
          jobTypeId: Number(form.jobTypeId),
          clientId: Number(form.clientId),
          departmentId: department.id,
          location: form.location,
          startDate,
          endDate,
          estimatedHours: estHours,
          requiredInspectorCount: 1,
          certificationIds: selectedType?.certRequirements.map((r) => r.certification.id) ?? [],
          autoCompleteOnEndDate: true,
          rateBasis: 'day',
          teamSlots: [{ inspectorId: row.id, startDate, endDate, dayRateUsd: null }],
        });
        onScheduled({ id: job.id, ref: job.ref });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not schedule');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={onClose} role="presentation">
      <div
        className="card w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-schedule-title"
      >
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 id="quick-schedule-title" className="text-lg font-semibold text-navy">
                Quick schedule
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {row.name} ({row.employeeNo}) · {row.department}
              </p>
            </div>
            <button type="button" className="text-sm text-slate-500 hover:text-navy" onClick={onClose}>
              Close
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium">From</label>
              <input type="date" className="input mt-1" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="text-xs font-medium">To</label>
              <input type="date" className="input mt-1" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              <DaysHint start={startDate} end={endDate} />
            </div>
          </div>

          {clashes.jobs.length > 0 && (
            <div className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs text-orange-900">
              <p className="font-medium">Already booked on these dates:</p>
              <ul className="mt-1 space-y-0.5">
                {clashes.jobs.map((a) => (
                  <li key={a.id}>
                    {a.ref ?? a.title} · {a.start} — {a.end} · {a.hoursPerDay}h/day
                  </li>
                ))}
              </ul>
              <p className="mt-1">You can still schedule; the planner will show a double booking.</p>
            </div>
          )}

          {clashes.off.length > 0 && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              <p className="font-medium">On leave / training in this range:</p>
              <ul className="mt-1 space-y-0.5">
                {clashes.off.map((a) => (
                  <li key={a.id}>
                    {a.title} · {a.start} — {a.end}
                  </li>
                ))}
              </ul>
              <label className="flex items-start gap-2 mt-2 cursor-pointer">
                <input type="checkbox" className="mt-0.5" checked={leaveAck} onChange={(e) => setLeaveAck(e.target.checked)} />
                <span>Schedule anyway</span>
              </label>
            </div>
          )}

          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 gap-0.5">
            {(
              [
                { value: 'existing', label: 'Add to an open job' },
                { value: 'new', label: 'Create a short job' },
              ] as { value: Mode; label: string }[]
            ).map((o) => (
              <button
                key={o.value}
                type="button"
                className={`flex-1 px-2.5 py-1.5 text-xs rounded-md transition-colors ${
                  mode === o.value ? 'bg-white text-navy font-medium shadow-sm' : 'text-slate-600 hover:text-navy'
                }`}
                onClick={() => setMode(o.value)}
              >
                {o.label}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : mode === 'existing' ? (
            <div className="space-y-2">
              <input
                className="input"
                placeholder="Search ref, title, client or location…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {jobList.length === 0 ? (
                <p className="text-sm text-slate-500 py-4 text-center">
                  No open jobs in {department.name}
                  {search.trim() ? ' match this search' : ''}.
                </p>
              ) : (
                <ul className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                  {jobList.map(({ job, fits }) => {
                    const team = openAssignments(job);
                    const need = requiredTeamSize(job);
                    const onTeam = team.some((a) => a.inspector.id === row.id);
                    const selected = job.id === jobId;
                    return (
                      <li key={job.id}>
                        <button
                          type="button"
                          className={`w-full text-left px-3 py-2 text-sm ${
                            selected ? 'bg-teal/15 ring-2 ring-inset ring-teal' : 'hover:bg-slate-50'
                          }`}
                          onClick={() => setJobId(job.id)}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-navy">{job.ref}</span>
                            <span className="text-slate-600 truncate">{job.title}</span>
                            <span className="badge bg-slate-100 text-slate-600">{statusLabel(job.status)}</span>
                            {fits && <span className="badge bg-teal/15 text-teal">Dates overlap</span>}
                            {onTeam && <span className="badge bg-amber-100 text-amber-800">Already on team</span>}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {job.client?.name}
                            {job.location ? ` · ${job.location}` : ''} · {job.startDate.slice(0, 10)} —{' '}
                            {job.endDate.slice(0, 10)} · {team.length}/{need} PAX
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {selectedJob && (
                <p className="text-xs text-slate-500">
                  {openAssignments(selectedJob).some((a) => a.inspector.id === row.id)
                    ? `${row.name} is already on ${selectedJob.ref}; their dates will change to ${startDate} — ${endDate}.`
                    : openAssignments(selectedJob).length >= requiredTeamSize(selectedJob)
                      ? `${selectedJob.ref} already has ${openAssignments(selectedJob).length}/${requiredTeamSize(selectedJob)} PAX; ${row.name} will be added above target.`
                      : `${row.name} will be added to ${selectedJob.ref} for ${startDate} — ${endDate}. The job becomes Active.`}
                  {datesValid &&
                    !overlaps(selectedJob.startDate.slice(0, 10), selectedJob.endDate.slice(0, 10), startDate, endDate) &&
                    ' Note: these dates are outside the job’s own dates.'}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium">Job type</label>
                <select
                  className="input mt-1"
                  value={form.jobTypeId}
                  onChange={(e) => {
                    const type = jobTypes.find((t) => String(t.id) === e.target.value);
                    setForm((f) => ({
                      ...f,
                      jobTypeId: e.target.value,
                      title: !f.title || jobTypes.some((t) => t.name === f.title) ? type?.name ?? f.title : f.title,
                    }));
                  }}
                >
                  {jobTypes.length === 0 && <option value="">No job types in this department</option>}
                  {jobTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium">Job ref</label>
                  <input className="input mt-1" value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-medium">Client</label>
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
              </div>
              <div>
                <label className="text-xs font-medium">Title</label>
                <input className="input mt-1" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-medium">Location</label>
                <LocationPicker value={form.location} onChange={(location) => setForm((f) => ({ ...f, location }))} />
              </div>
              <p className="text-xs text-slate-500">
                Creates an Active single-inspector job: day rate from the job type, Est. hours{' '}
                {defaultHoursForJob(selectedType, 8)}h × {Math.max(1, days)} day{days === 1 ? '' : 's'} = {estHours}h,
                auto-completes on the end date. Edit the job afterwards for scope or other details.
              </p>
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="p-4 border-t border-slate-100 flex flex-wrap items-center gap-2 justify-end">
          {mode === 'existing' && selectedJob && (
            <Link to={deptPath(`jobs/${selectedJob.id}`)} className="text-xs text-teal hover:underline mr-auto">
              Open {selectedJob.ref} →
            </Link>
          )}
          <button type="button" className="btn-secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn-primary" disabled={!canSave} onClick={save}>
            {busy ? 'Saving…' : mode === 'existing' ? 'Assign' : 'Create & assign'}
          </button>
        </div>
      </div>
    </div>
  );
}
