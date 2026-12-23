import { useEffect, useState } from 'react';
import { api, type JobLocation } from '../../lib/api';
import { formatCoordinates } from '../../lib/coords';
import { CoordinatesInput, coordsPayload } from '../jobs/CoordinatesInput';

/** CM-059: Admin manages the job location pick-list. */
export function LocationsSettings() {
  const [items, setItems] = useState<JobLocation[] | null>(null);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editCoords, setEditCoords] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () =>
    api
      .locations({ all: true })
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load locations'));

  useEffect(() => {
    load();
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    run(async () => {
      await api.createLocation(name);
      setNewName('');
    });
  };

  const saveEdit = (id: number) =>
    run(async () => {
      await api.updateLocation(id, { name: editName, ...coordsPayload(editCoords) });
      setEditingId(null);
    });

  const remove = (l: JobLocation) => {
    if (!window.confirm(`Delete "${l.name}" from the list? Existing jobs keep their location text.`)) return;
    run(() => api.deleteLocation(l.id));
  };

  return (
    <div className="card overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100">
        <h2 className="font-semibold text-navy">Job locations</h2>
        <p className="text-xs text-slate-500">
          Pick-list for the job Location field. Staff can also add a new place from the job form. Each place can have a
          map pin; jobs at that location are pinned there unless the job has its own coordinates. Hidden places stay on
          existing jobs but are not offered for new ones.
        </p>
      </div>
      <form onSubmit={add} className="flex flex-wrap gap-2 px-4 py-3 border-b border-slate-100">
        <input
          className="input max-w-xs"
          placeholder="New location, e.g. Mesaieed (MIC)"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="btn-primary text-sm" disabled={busy || !newName.trim()}>
          Add location
        </button>
      </form>
      {error && <p className="text-sm text-red-600 px-4 pt-3">{error}</p>}
      <ul className="divide-y divide-slate-100">
        {items === null && <li className="px-4 py-3 text-sm text-slate-400">Loading…</li>}
        {items?.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
            {editingId === l.id ? (
              <div className="flex flex-wrap gap-2 items-start">
                <input
                  className="input max-w-xs"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  autoFocus
                />
                <div className="w-80">
                  <CoordinatesInput
                    className="input"
                    value={editCoords}
                    onChange={setEditCoords}
                    hint="Site pin used for jobs at this location."
                  />
                </div>
                <button type="button" className="btn-primary text-xs" disabled={busy} onClick={() => saveEdit(l.id)}>
                  Save
                </button>
                <button type="button" className="btn-secondary text-xs" onClick={() => setEditingId(null)}>
                  Cancel
                </button>
              </div>
            ) : (
              <span>
                <span className={l.active ? 'text-navy' : 'text-slate-400 line-through'}>{l.name}</span>
                <span className="ml-2 text-[11px] text-slate-400">
                  {l.latitude != null && l.longitude != null
                    ? `pin ${formatCoordinates(l.latitude, l.longitude)}`
                    : 'no pin'}
                </span>
              </span>
            )}
            {editingId !== l.id && (
              <div className="flex gap-2">
                <button
                  type="button"
                  className="text-xs text-slate-500 hover:text-navy"
                  onClick={() => {
                    setEditingId(l.id);
                    setEditName(l.name);
                    setEditCoords(formatCoordinates(l.latitude, l.longitude));
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="text-xs text-slate-500 hover:text-navy"
                  disabled={busy}
                  onClick={() => run(() => api.updateLocation(l.id, { active: !l.active }))}
                >
                  {l.active ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="text-xs text-red-600 hover:text-red-800"
                  disabled={busy}
                  onClick={() => remove(l)}
                >
                  Delete
                </button>
              </div>
            )}
          </li>
        ))}
        {items?.length === 0 && <li className="px-4 py-3 text-sm text-slate-400">No locations yet.</li>}
      </ul>
    </div>
  );
}
