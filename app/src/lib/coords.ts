export type LatLng = { lat: number; lng: number };

function valid(lat: number, lng: number) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * CM-068: accepts "25.2854, 51.5310", "25.2854 51.5310" or a pasted Google Maps link
 * (…/@25.28,51.53,… · ?q=25.28,51.53 · !3d25.28!4d51.53). Blank → null.
 */
export function parseCoordinates(text: string): LatLng | null | 'invalid' {
  const raw = text.trim();
  if (!raw) return null;
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /[?&](?:q|query|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/,
  ];
  for (const re of patterns) {
    const m = raw.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      return valid(lat, lng) ? { lat, lng } : 'invalid';
    }
  }
  return 'invalid';
}

export function formatCoordinates(lat?: number | null, lng?: number | null): string {
  if (lat == null || lng == null) return '';
  return `${Number(lat.toFixed(6))}, ${Number(lng.toFixed(6))}`;
}

export function mapsLink(c: LatLng) {
  return `https://www.google.com/maps?q=${c.lat},${c.lng}`;
}
