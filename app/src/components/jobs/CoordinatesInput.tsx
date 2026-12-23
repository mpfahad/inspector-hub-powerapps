import { mapsLink, parseCoordinates } from '../../lib/coords';

/** CM-068: optional exact pin as one text field (lat, lng or a Google Maps link). */
export function CoordinatesInput({
  value,
  onChange,
  hint,
  className = 'input mt-1',
}: {
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  className?: string;
}) {
  const parsed = parseCoordinates(value);
  return (
    <div>
      <input
        className={className}
        value={value}
        placeholder="Optional, e.g. 24.9917, 51.5492 or paste a Google Maps link"
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const p = parseCoordinates(value);
          if (p && p !== 'invalid') onChange(`${p.lat}, ${p.lng}`);
        }}
      />
      {parsed === 'invalid' ? (
        <p className="text-[11px] text-red-600 mt-1">
          Not recognised. Use “latitude, longitude” (e.g. 24.9917, 51.5492) or a Google Maps link.
        </p>
      ) : parsed ? (
        <p className="text-[11px] text-slate-500 mt-1">
          Exact pin set ·{' '}
          <a href={mapsLink(parsed)} target="_blank" rel="noreferrer" className="text-teal hover:underline">
            check on map
          </a>
        </p>
      ) : (
        hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>
      )}
    </div>
  );
}

/** Payload values for a coordinates field: null pair when blank, throws when invalid. */
export function coordsPayload(value: string): { latitude: number | null; longitude: number | null } {
  const p = parseCoordinates(value);
  if (p === 'invalid') throw new Error('Coordinates are not valid — use “latitude, longitude” or leave blank.');
  return p ? { latitude: p.lat, longitude: p.lng } : { latitude: null, longitude: null };
}
