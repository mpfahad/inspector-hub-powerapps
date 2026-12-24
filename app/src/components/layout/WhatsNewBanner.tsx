import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, type ReleaseNote } from '../../lib/api';

const storageKey = (email: string) => `ih-whats-new-dismissed:${email.toLowerCase()}`;
/** Releases older than this are not pushed on users who never saw them. */
const RECENT_DAYS = 30;

/** Changes when items are added to a release, so the banner shows again. */
const signature = (r: ReleaseNote) => `${r.id}:${r.items.length}`;

function readSeen(email: string): string[] {
  const raw = localStorage.getItem(storageKey(email));
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [raw];
  }
}

function isRecent(r: ReleaseNote) {
  return Date.now() - new Date(`${r.date}T00:00:00`).getTime() <= RECENT_DAYS * 86400000;
}

/** Unseen release notes for the user's role; dismissed per user, re-opened from the bell (#whats-new). */
export function WhatsNewBanner() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [all, setAll] = useState<ReleaseNote[]>([]);
  const [shown, setShown] = useState<ReleaseNote[]>([]);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .releaseNotes()
      .then((list) => {
        setAll(list);
        const seen = new Set(readSeen(user.email));
        setShown(list.filter((r) => isRecent(r) && !seen.has(signature(r))));
      })
      .catch(() => setAll([]));
  }, [user?.email]);

  useEffect(() => {
    if (location.hash === '#whats-new' && all.length) {
      setShown((cur) => (cur.length ? cur : all.slice(0, 1)));
      setExpanded(true);
      navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location.hash, all]);

  if (!user || shown.length === 0) return null;
  const latest = shown[0];

  const dismiss = () => {
    const seen = new Set(readSeen(user.email));
    for (const r of all) seen.add(signature(r));
    localStorage.setItem(storageKey(user.email), JSON.stringify([...seen].slice(-50)));
    setShown([]);
    setExpanded(false);
  };

  return (
    <div className="mb-6 rounded-xl border border-teal/30 bg-teal/5 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal">What's new · {latest.date}</p>
          <h2 className="text-sm font-semibold text-navy mt-0.5">
            {latest.title}
            {shown.length > 1 && <span className="font-normal text-slate-500"> + {shown.length - 1} earlier update(s)</span>}
          </h2>
          {!expanded && (
            <p className="text-xs text-slate-600 mt-1">
              {shown.flatMap((r) => r.items.map((i) => i.title)).join(' · ')}
            </p>
          )}
        </div>
        <div className="flex gap-2 shrink-0">
          <button type="button" className="btn-secondary text-xs px-3 py-1.5" onClick={() => setExpanded((v) => !v)}>
            {expanded ? 'Hide details' : 'Show details'}
          </button>
          <button type="button" className="btn-primary text-xs px-3 py-1.5" onClick={dismiss}>
            Got it
          </button>
        </div>
      </div>
      {expanded &&
        shown.map((r, idx) => (
          <div key={r.id} className="mt-3">
            {(shown.length > 1 || idx > 0) && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">{r.date}</p>
            )}
            <ul className="space-y-2">
              {r.items.map((i) => (
                <li key={i.title} className="text-sm">
                  <span className="font-medium text-navy">{i.title}.</span>{' '}
                  <span className="text-slate-600">{i.body}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}
