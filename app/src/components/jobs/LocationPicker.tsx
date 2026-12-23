import { useEffect, useMemo, useRef, useState } from 'react';
import { api, type JobLocation } from '../../lib/api';

/**
 * CM-059: location field with the predefined list. Typing filters the list;
 * a new name can be added to the list from here (Admin can also manage it in Settings).
 */
export function LocationPicker({
  value,
  onChange,
  className = 'input mt-1',
}: {
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [items, setItems] = useState<JobLocation[]>([]);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.locations().then(setItems).catch(() => setItems([]));
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const q = value.trim().toLowerCase();
  const matches = useMemo(
    () => (q ? items.filter((l) => l.name.toLowerCase().includes(q)) : items),
    [items, q]
  );
  const exact = items.find((l) => l.name.toLowerCase() === q);

  const pick = (name: string) => {
    onChange(name);
    setOpen(false);
    setError('');
  };

  const addToList = async () => {
    const name = value.trim();
    if (!name) return;
    setAdding(true);
    setError('');
    try {
      const created = await api.createLocation(name);
      setItems((prev) =>
        prev.some((l) => l.id === created.id) ? prev : [...prev, created]
      );
      pick(created.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add location');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <input
        className={className}
        value={value}
        placeholder="Pick or type a location…"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          }
          if (e.key === 'Enter' && open) {
            e.preventDefault();
            if (exact) pick(exact.name);
            else if (matches.length === 1) pick(matches[0].name);
            else if (value.trim()) addToList();
          }
        }}
      />
      {open && (
        <div className="absolute z-20 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg text-sm">
          {matches.map((l) => (
            <button
              key={l.id}
              type="button"
              className={`w-full text-left px-3 py-1.5 hover:bg-teal/10 ${
                l.name === value ? 'bg-teal/10 font-medium' : ''
              }`}
              onClick={() => pick(l.name)}
            >
              {l.name}
            </button>
          ))}
          {matches.length === 0 && !value.trim() && (
            <p className="px-3 py-2 text-slate-400">No locations in the list yet.</p>
          )}
          {value.trim() && !exact && (
            <button
              type="button"
              disabled={adding}
              className="w-full text-left px-3 py-2 border-t border-slate-100 text-teal font-medium hover:bg-teal/10"
              onClick={addToList}
            >
              {adding ? 'Adding…' : `+ Add “${value.trim()}” to the list`}
            </button>
          )}
        </div>
      )}
      {error && <p className="text-xs text-red-600 mt-1">{error}</p>}
    </div>
  );
}
