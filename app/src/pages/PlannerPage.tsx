import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { api, type PlannerAllocation, type PlannerData } from '../lib/api';
import { useDepartment } from '../context/DepartmentContext';
import {
  addDays,
  BAND_STYLES,
  conflictClass,
  conflictLabel,
  fmtRange,
  HALF_DAY_HOURS,
  initials,
  isHalfDayBooked,
  isWeekend,
  KIND_STYLES,
} from '../lib/planner';
import { QuickScheduleModal } from '../components/planner/QuickScheduleModal';

type ViewMode = 'day' | 'week' | 'month';

const VIEW_STEP: Record<ViewMode, number> = { day: 1, week: 7, month: 28 };

function KpiCard({
  label,
  value,
  sub,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  sub: string;
  accent?: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`card p-4 text-left w-full ${onClick ? 'hover:border-teal/40 hover:shadow-md transition-all' : ''}`}
    >
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">{label}</div>
      <div className={`text-2xl font-bold ${accent ?? 'text-navy'}`}>{value}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
    </button>
  );
}

function InspectorAvatar({ name }: { name: string }) {
  return (
    <div className="h-8 w-8 rounded-full bg-gradient-to-br from-steel to-navy text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
      {initials(name)}
    </div>
  );
}

function AllocationBar({
  allocation,
  span,
  offset,
  total,
  deptPath,
}: {
  allocation: PlannerAllocation;
  span: number;
  offset: number;
  total: number;
  deptPath: (suffix?: string) => string;
}) {
  const icon = allocation.kind === 'leave' ? '✈' : allocation.kind === 'training' ? '🎓' : '📋';
  const half = allocation.kind === 'job' && isHalfDayBooked(allocation.hoursPerDay);
  const className = `absolute rounded-md text-[11px] font-medium px-2 flex items-center gap-1 shadow-sm border truncate z-[1] ${KIND_STYLES[allocation.kind]}`;
  // Half-day jobs: full height, half the horizontal span (left-aligned in the day range).
  const style: CSSProperties = {
    left: `calc(${(offset / total) * 100}% + 2px)`,
    width: half
      ? `calc(${(span / total) * 50}% - 4px)`
      : `calc(${(span / total) * 100}% - 4px)`,
    top: '6px',
    bottom: '6px',
  };
  const title = `${allocation.title}${allocation.ref ? ` (${allocation.ref})` : ''}\n${allocation.start} → ${allocation.end} · ${allocation.hoursPerDay}h/day${
    half ? ` (half day <${HALF_DAY_HOURS}h)` : ''
  }${allocation.location ? `\n${allocation.location}` : ''}`;

  if (allocation.kind === 'job' && allocation.jobId) {
    return (
      <Link to={deptPath(`jobs/${allocation.jobId}`)} className={className} style={style} title={title}>
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{allocation.ref ?? allocation.title}</span>
      </Link>
    );
  }

  return (
    <div className={className} style={style} title={title}>
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{allocation.ref ?? allocation.title}</span>
    </div>
  );
}

type PlannerRow = PlannerData['inspectors'][number];
type DragRange = { inspectorId: number; from: string; to: string };

function TimelineGrid({
  data,
  deptPath,
  onPickRange,
}: {
  data: PlannerData;
  deptPath: (suffix?: string) => string;
  onPickRange: (row: PlannerRow, start: string, end: string) => void;
}) {
  const isoList = data.days;
  const [drag, setDrag] = useState<DragRange | null>(null);

  useEffect(() => {
    if (!drag) return;
    const finish = () => {
      const row = data.inspectors.find((r) => r.id === drag.inspectorId);
      const [start, end] = drag.from <= drag.to ? [drag.from, drag.to] : [drag.to, drag.from];
      setDrag(null);
      if (row) onPickRange(row, start, end);
    };
    window.addEventListener('mouseup', finish);
    return () => window.removeEventListener('mouseup', finish);
  }, [drag, data.inspectors, onPickRange]);

  const inDrag = (inspectorId: number, date: string) => {
    if (!drag || drag.inspectorId !== inspectorId) return false;
    const [a, b] = drag.from <= drag.to ? [drag.from, drag.to] : [drag.to, drag.from];
    return date >= a && date <= b;
  };

  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <div className="min-w-[1100px]">
          <div className="grid grid-cols-[240px_1fr] border-b border-slate-200 sticky top-0 z-10" style={{ background: 'var(--table-head)' }}>
            <div className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 border-r border-slate-200">
              Inspector
            </div>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))` }}>
              {data.days.map((d) => (
                <div
                  key={d}
                  className={`px-1 py-3 text-center border-r border-slate-200 last:border-r-0 ${isWeekend(d) ? 'planner-weekend' : ''}`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-500">
                    {new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' })}
                  </div>
                  <div className="text-sm font-semibold text-navy">{new Date(d + 'T12:00:00').getDate()}</div>
                </div>
              ))}
            </div>
          </div>

          {data.inspectors.length === 0 ? (
            <p className="text-sm text-slate-500 p-8 text-center">No inspectors match this filter.</p>
          ) : (
            data.inspectors.map((row) => {
              const startIso = isoList[0];
              const endIso = isoList[isoList.length - 1];
              const items = row.allocations.filter((a) => a.end >= startIso && a.start <= endIso);

              return (
                <div
                  key={row.id}
                  className="grid grid-cols-[240px_1fr] border-b border-slate-100 last:border-b-0 hover:bg-slate-50/50"
                >
                  <div className="px-4 py-3 border-r border-slate-200 flex items-center gap-2.5">
                    <InspectorAvatar name={row.name} />
                    <div className="min-w-0">
                      <Link to={deptPath(`inspectors/${row.id}`)} className="text-xs font-medium text-navy hover:text-teal truncate block">
                        {row.name}
                      </Link>
                      <div className="text-[10px] text-slate-500">
                        {row.department} · {row.utilization}% util
                      </div>
                      <div className="text-[10px] text-slate-400 tabular-nums">
                        {Math.round(row.dayBands.reduce((s, b) => s + (b.hours || 0), 0) * 10) / 10}h booked
                        {row.weeklyCapacityHrs != null ? ` / ${row.weeklyCapacityHrs}h cap` : ''}
                      </div>
                    </div>
                  </div>
                  <div
                    className="relative grid min-h-[56px] select-none"
                    style={{ gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))` }}
                  >
                    {row.dayBands.map(({ date, band, hours }) => (
                      <div
                        key={date}
                        title={`${date}: ${hours}h — ${BAND_STYLES[band].label}\nClick or drag to schedule`}
                        onMouseDown={(e) => {
                          if (e.button !== 0) return;
                          e.preventDefault();
                          setDrag({ inspectorId: row.id, from: date, to: date });
                        }}
                        onMouseEnter={() =>
                          setDrag((d) => (d && d.inspectorId === row.id ? { ...d, to: date } : d))
                        }
                        className={`h-14 border-r border-slate-100 last:border-r-0 relative cursor-cell ${
                          isWeekend(date) ? 'planner-weekend' : ''
                        } ${BAND_STYLES[band].cell} ${
                          inDrag(row.id, date) ? 'outline outline-2 -outline-offset-2 outline-teal bg-teal/15' : ''
                        }`}
                      >
                        {hours > 0 && (
                          <span className="absolute bottom-0.5 inset-x-0 text-center text-[9px] font-medium text-slate-600 tabular-nums pointer-events-none z-[2]">
                            {hours}h
                          </span>
                        )}
                      </div>
                    ))}
                    {items.flatMap((a) => {
                      const aStart = a.start < startIso ? startIso : a.start;
                      const aEnd = a.end > endIso ? endIso : a.end;
                      const offset = isoList.indexOf(aStart);
                      const span = isoList.indexOf(aEnd) - offset + 1;
                      if (offset < 0 || span <= 0) return [];

                      // Half-day jobs: one half-width segment per day (not 50% of the whole span).
                      const halfJob = a.kind === 'job' && isHalfDayBooked(a.hoursPerDay);
                      if (halfJob && span > 1) {
                        return isoList.slice(offset, offset + span).map((day, i) => (
                          <AllocationBar
                            key={`${a.id}-${day}`}
                            allocation={{ ...a, start: day, end: day }}
                            offset={offset + i}
                            span={1}
                            total={data.days.length}
                            deptPath={deptPath}
                          />
                        ));
                      }

                      return [
                        <AllocationBar
                          key={a.id}
                          allocation={a}
                          offset={offset}
                          span={span}
                          total={data.days.length}
                          deptPath={deptPath}
                        />,
                      ];
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

export function PlannerPage() {
  const { department: dept, deptPath } = useDepartment();
  const [view, setView] = useState<ViewMode>('week');
  const [anchor, setAnchor] = useState<string | undefined>(undefined);
  const [data, setData] = useState<PlannerData | null>(null);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [picked, setPicked] = useState<{ row: PlannerRow; start: string; end: string } | null>(null);
  const [scheduled, setScheduled] = useState<{ id: number; ref: string; name: string } | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!dept) return;
    api.planner({ weekStart: anchor, view, department: dept.name }).then(setData);
  }, [anchor, view, dept?.id, dept?.name, reload]);

  const onPickRange = useCallback((row: PlannerRow, start: string, end: string) => {
    setPicked({ row, start, end });
  }, []);

  const step = VIEW_STEP[view];

  const shift = (dir: -1 | 1) => {
    const base = data?.anchor ?? new Date().toISOString().slice(0, 10);
    setAnchor(addDays(base, dir * step));
  };

  const goToday = () => setAnchor(undefined);

  const dayCount = data?.days.length ?? 7;

  if (!dept) return <p className="text-slate-500">Loading department…</p>;
  if (!data) return <p className="text-slate-500">Loading resource planner…</p>;

  return (
    <div className="max-w-[1800px] mx-auto space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal mb-1">Planning</p>
          <h1 className="text-2xl font-bold text-navy">Resource Planner · {dept.name}</h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Capacity and allocations for this department’s inspectors. Cross-dept jobs still appear on a loaned
            inspector’s row (utilization stays here).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-slate-200 bg-white p-0.5">
            {(['day', 'week', 'month'] as ViewMode[]).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`px-3 py-1.5 text-xs rounded-md capitalize ${view === v ? 'bg-teal/10 text-navy font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                {v}
              </button>
            ))}
          </div>
          <span className="badge bg-slate-100 text-slate-600 h-9 inline-flex items-center px-3">{dept.code}</span>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Utilization"
          value={`${data.capacity.utilization}%`}
          sub={`${data.capacity.booked}h booked of ${data.capacity.totalCapacity}h`}
        />
        <KpiCard
          label="Available"
          value={`${data.capacity.available}h`}
          sub="Spare capacity in window"
          accent="text-teal"
        />
        <KpiCard
          label="On leave"
          value={`${data.capacity.onLeave}h`}
          sub="Recorded time off"
          accent="text-amber-700"
        />
        <KpiCard
          label="Training"
          value={`${data.capacity.onTraining}h`}
          sub="Courses / recerts"
          accent="text-steel"
        />
        <KpiCard
          label="Conflicts"
          value={data.conflicts.length}
          sub={data.conflicts.length ? 'View & resolve →' : 'Schedule is clean'}
          accent={data.conflicts.length ? 'text-red-600' : 'text-teal'}
          onClick={() => setConflictsOpen(true)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn-secondary text-sm px-3" onClick={() => shift(-1)}>←</button>
        <button type="button" className="btn-secondary text-sm min-w-[240px]" onClick={goToday}>
          {fmtRange(data.weekStart, dayCount)}
        </button>
        <button type="button" className="btn-secondary text-sm px-3" onClick={() => shift(1)}>→</button>
        <div className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded-sm bg-gradient-to-r from-navy to-steel" />
            <span className="text-slate-500">Job (half-width if &lt;6h/day)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded-sm bg-amber-100 border border-amber-300" />
            <span className="text-slate-500">Leave</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-5 rounded-sm bg-steel/20 border border-steel/40" />
            <span className="text-slate-500">Training</span>
          </div>
          <span className="text-slate-300 hidden sm:inline">|</span>
          {(
            ['available', 'heavy', 'full', 'off'] as (keyof typeof BAND_STYLES)[]
          ).map((b) => (
            <div key={b} className="flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-full ${BAND_STYLES[b].dot}`} />
              <span className="text-slate-500">{BAND_STYLES[b].label}</span>
            </div>
          ))}
        </div>
      </div>

      {scheduled ? (
        <div className="rounded-lg border border-teal/30 bg-teal/10 px-4 py-2 text-sm text-navy flex flex-wrap items-center gap-2">
          <span>
            Scheduled {scheduled.name} on{' '}
            <Link to={deptPath(`jobs/${scheduled.id}`)} className="font-medium text-teal hover:underline">
              {scheduled.ref}
            </Link>
            .
          </span>
          <button type="button" className="ml-auto text-xs text-slate-500 hover:text-navy" onClick={() => setScheduled(null)}>
            Dismiss
          </button>
        </div>
      ) : (
        <p className="text-xs text-slate-500">
          Click an inspector’s day, or drag across several days, to schedule them on an open job or a new short job.
        </p>
      )}

      <TimelineGrid data={data} deptPath={deptPath} onPickRange={onPickRange} />

      {picked && (
        <QuickScheduleModal
          row={picked.row}
          start={picked.start}
          end={picked.end}
          department={dept}
          deptPath={deptPath}
          onClose={() => setPicked(null)}
          onScheduled={(job) => {
            setScheduled({ ...job, name: picked.row.name });
            setPicked(null);
            setReload((n) => n + 1);
          }}
        />
      )}

      {conflictsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" onClick={() => setConflictsOpen(false)}>
          <div className="card max-w-2xl w-full max-h-[80vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-slate-100">
              <h2 className="text-lg font-semibold text-navy">Detected conflicts ({data.conflicts.length})</h2>
              <p className="text-sm text-slate-500 mt-1">Scheduling clashes in the current window.</p>
            </div>
            <div className="overflow-y-auto p-4 space-y-2 flex-1">
              {data.conflicts.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-8">No conflicts — schedule is clean.</p>
              ) : (
                data.conflicts.map((c, i) => (
                  <div key={i} className="border border-slate-200 rounded-lg p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-sm text-navy">{c.inspectorName}</span>
                      <span className="badge bg-slate-100">{c.date}</span>
                      <span className={`badge border ${conflictClass(c.type)}`}>{conflictLabel(c.type)}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{c.detail}</p>
                    <Link to={deptPath(`inspectors/${c.inspectorId}`)} className="text-xs text-teal hover:underline mt-2 inline-block">
                      View inspector →
                    </Link>
                  </div>
                ))
              )}
            </div>
            <div className="p-4 border-t border-slate-100">
              <button type="button" className="btn-secondary" onClick={() => setConflictsOpen(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
