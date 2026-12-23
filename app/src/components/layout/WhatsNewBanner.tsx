import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api, type ReleaseNote } from '../../lib/api';

const storageKey = (email: string) => `ih-whats-new-dismissed:${email.toLowerCase()}`;

/** Latest release notes for the user's role; dismissed per user, re-opened from the bell (#whats-new). */
export function WhatsNewBanner() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [release, setRelease] = useState<ReleaseNote | null>(null);
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .releaseNotes()
      .then((list) => {
        const latest = list[0] ?? null;
        setRelease(latest);
        if (latest && localStorage.getItem(storageKey(user.email)) !== latest.id) setVisible(true);
      })
      .catch(() => setRelease(null));
  }, [user?.email]);

  useEffect(() => {
    if (location.hash === '#whats-new' && release) {
      setVisible(true);
      setExpanded(true);
      navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    }
  }, [location.hash, release]);

  if (!user || !release || !visible) return null;

  const dismiss = () => {
    localStorage.setItem(storageKey(user.email), release.id);
    setVisible(false);
    setExpanded(false);
  };

  return (
    <div className="mb-6 rounded-xl border border-teal/30 bg-teal/5 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-teal">What's new · {release.date}</p>
          <h2 className="text-sm font-semibold text-navy mt-0.5">{release.title}</h2>
          {!expanded && (
            <p className="text-xs text-slate-600 mt-1">{release.items.map((i) => i.title).join(' · ')}</p>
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
      {expanded && (
        <ul className="mt-3 space-y-2">
          {release.items.map((i) => (
            <li key={i.title} className="text-sm">
              <span className="font-medium text-navy">{i.title}.</span>{' '}
              <span className="text-slate-600">{i.body}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
