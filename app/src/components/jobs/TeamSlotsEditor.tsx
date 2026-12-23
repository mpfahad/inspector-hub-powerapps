import { useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '../../lib/money';

export type TeamSlot = {
  key: string;
  assignmentId?: number;
  inspectorId: string;
  startDate: string;
  endDate: string;
  dayRate: string;
};

export type TeamSlotInspectorOption = {
  id: number;
  name: string;
  employeeNo: string;
  department?: { id?: number; name: string };
};

/** CM-061: type-to-search inspector picker; the job's own department is listed first. */
function InspectorPicker({
  value,
  inspectors,
  homeDepartmentId,
  takenIds,
  disabled,
  onSelect,
}: {
  value: string;
  inspectors: TeamSlotInspectorOption[];
  homeDepartmentId?: number;
  takenIds: Set<string>;
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const selected = inspectors.find((i) => String(i.id) === value);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (i: TeamSlotInspectorOption) =>
      !q ||
      i.name.toLowerCase().includes(q) ||
      i.employeeNo.toLowerCase().includes(q) ||
      (i.department?.name ?? '').toLowerCase().includes(q);
    const list = inspectors.filter(match).sort((a, b) => a.name.localeCompare(b.name));
    if (homeDepartmentId == null) return [{ label: '', items: list }];
    return [
      { label: 'This department', items: list.filter((i) => i.department?.id === homeDepartmentId) },
      { label: 'Other departments', items: list.filter((i) => i.department?.id !== homeDepartmentId) },
    ].filter((g) => g.items.length > 0);
  }, [inspectors, query, homeDepartmentId]);

  const pick = (id: string) => {
    onSelect(id);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={boxRef} className="relative mt-1">
      <input
        className="input"
        disabled={disabled}
        placeholder={selected ? '' : 'Search name or employee no.…'}
        value={open ? query : selected ? `${selected.name} (${selected.employeeNo})` : ''}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
          if (e.key === 'Enter') {
            e.preventDefault();
            const first = groups.flatMap((g) => g.items).find((i) => !takenIds.has(String(i.id)) || String(i.id) === value);
            if (first) pick(String(first.id));
          }
        }}
      />
      {open && !disabled && (
        <div className="absolute z-20 mt-1 w-full min-w-[340px] max-h-64 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg text-sm">
          <button
            type="button"
            className="w-full text-left px-3 py-1.5 text-slate-500 hover:bg-slate-50"
            onClick={() => pick('')}
          >
            — Leave blank —
          </button>
          {groups.length === 0 && <p className="px-3 py-2 text-slate-400">No inspectors match.</p>}
          {groups.map((g) => (
            <div key={g.label || 'all'}>
              {g.label && (
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {g.label}
                </div>
              )}
              {g.items.map((ins) => {
                const taken = takenIds.has(String(ins.id)) && String(ins.id) !== value;
                return (
                  <button
                    key={ins.id}
                    type="button"
                    disabled={taken}
                    className={`w-full text-left px-3 py-1.5 hover:bg-teal/10 disabled:opacity-40 disabled:cursor-not-allowed ${
                      String(ins.id) === value ? 'bg-teal/10 font-medium' : ''
                    }`}
                    onClick={() => pick(String(ins.id))}
                  >
                    {ins.name} <span className="text-slate-400">({ins.employeeNo})</span>
                    {ins.department && <span className="text-slate-400"> · {ins.department.name}</span>}
                    {taken && <span className="text-slate-400"> · already on team</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Inclusive calendar days between YYYY-MM-DD dates. */
export function inclusiveDays(start: string, end: string): number {
  if (!start || !end || end < start) return 0;
  const a = new Date(start.slice(0, 10) + 'T00:00:00');
  const b = new Date(end.slice(0, 10) + 'T00:00:00');
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000) + 1;
}

/** CM-060: "N days (inclusive)" under a start/end date pair. */
export function DaysHint({ start, end }: { start: string; end: string }) {
  if (!start || !end) return null;
  if (end < start) return <p className="text-[11px] text-red-600 mt-1">End is before start</p>;
  const n = inclusiveDays(start, end);
  return (
    <p className="text-[11px] text-slate-500 mt-1">
      {n} day{n === 1 ? '' : 's'} (start and end included)
    </p>
  );
}

export function slotRowTotal(slot: TeamSlot, rateBasis: 'day' | 'hourly' = 'day', estHours = 0): number {
  const rate = Number(slot.dayRate);
  if (!Number.isFinite(rate) || rate < 0) return 0;
  if (rateBasis === 'hourly') {
    const hours = Number.isFinite(estHours) && estHours > 0 ? estHours : 0;
    return hours * rate;
  }
  return inclusiveDays(slot.startDate, slot.endDate) * rate;
}

export function emptyTeamSlots(
  count: number,
  defaults: { startDate: string; endDate: string; dayRate?: string }
): TeamSlot[] {
  const n = Math.min(20, Math.max(0, count));
  const dayRate = defaults.dayRate ?? '';
  return Array.from({ length: n }, (_, i) => ({
    key: `slot-${i}-${Math.random().toString(36).slice(2, 8)}`,
    inspectorId: '',
    startDate: defaults.startDate,
    endDate: defaults.endDate,
    dayRate,
  }));
}

export function filledTeamSlots(slots: TeamSlot[]) {
  return slots.filter((s) => s.inspectorId);
}

type Props = {
  slots: TeamSlot[];
  inspectors: TeamSlotInspectorOption[];
  onChange: (slots: TeamSlot[]) => void;
  disabled?: boolean;
  rateBasis?: 'day' | 'hourly';
  /** Used for hourly row totals (job estimated hours / team size when known). */
  hoursPerSlot?: number;
  /** Commercial rate from job type default price — preferred over inspector billable. */
  jobTypeRate?: number | null;
  /** Job's department; its inspectors are listed first in the picker. */
  homeDepartmentId?: number;
};

export function TeamSlotsEditor({
  slots,
  inspectors,
  onChange,
  disabled,
  rateBasis = 'day',
  hoursPerSlot = 0,
  jobTypeRate = null,
  homeDepartmentId,
}: Props) {
  const update = (key: string, patch: Partial<TeamSlot>) => {
    onChange(slots.map((s) => (s.key === key ? { ...s, ...patch } : s)));
  };

  const resolveRate = () =>
    jobTypeRate != null && Number.isFinite(jobTypeRate) ? String(jobTypeRate) : '';

  const usedIds = new Set(slots.map((s) => s.inspectorId).filter(Boolean));

  const teamTotal = slots.reduce((sum, s) => sum + slotRowTotal(s, rateBasis, hoursPerSlot), 0);

  return (
    <div className="space-y-3">
      {slots.map((slot, index) => {
        const days = inclusiveDays(slot.startDate, slot.endDate);
        const total = slotRowTotal(slot, rateBasis, hoursPerSlot);
        return (
          <div
            key={slot.key}
            className="rounded-lg border border-slate-200 p-3 grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,0.9fr))_minmax(0,0.8fr)] gap-3 items-end"
          >
            <div>
              <label className="text-xs text-slate-500">Inspector {index + 1}</label>
              <InspectorPicker
                value={slot.inspectorId}
                inspectors={inspectors}
                homeDepartmentId={homeDepartmentId}
                takenIds={usedIds}
                disabled={disabled}
                onSelect={(id) =>
                  update(slot.key, {
                    inspectorId: id,
                    dayRate: id ? resolveRate() || slot.dayRate : slot.dayRate,
                  })
                }
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Start</label>
              <input
                type="date"
                className="input mt-1"
                value={slot.startDate}
                disabled={disabled}
                onChange={(e) => update(slot.key, { startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">End</label>
              <input
                type="date"
                className="input mt-1"
                value={slot.endDate}
                disabled={disabled}
                onChange={(e) => update(slot.key, { endDate: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">
                {rateBasis === 'hourly' ? 'Hourly rate (QAR)' : 'Day rate (QAR)'}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                className="input mt-1"
                value={slot.dayRate}
                disabled={disabled}
                onChange={(e) => update(slot.key, { dayRate: e.target.value })}
              />
            </div>
            <div className="text-sm pb-2">
              <div className="text-xs text-slate-500">Row total</div>
              <div className="font-medium text-navy tabular-nums">
                {slot.dayRate !== '' && (rateBasis === 'hourly' ? hoursPerSlot > 0 : days > 0)
                  ? formatMoney(total)
                  : '—'}
              </div>
              {rateBasis === 'hourly' ? (
                hoursPerSlot > 0 && (
                  <div className="text-[11px] text-slate-400">
                    ~{hoursPerSlot}h × rate
                  </div>
                )
              ) : (
                days > 0 && (
                  <div className="text-[11px] text-slate-400">
                    {days} day{days === 1 ? '' : 's'}
                  </div>
                )
              )}
            </div>
          </div>
        );
      })}
      {slots.length > 0 && (
        <div className="flex justify-end text-sm text-slate-600">
          Team total (est.):{' '}
          <span className="font-semibold text-navy ml-1 tabular-nums">{formatMoney(teamTotal)}</span>
        </div>
      )}
    </div>
  );
}
