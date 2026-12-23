import { useState } from 'react';

export type RevealedPassword = {
  email: string;
  fullName: string;
  role: string;
  temporaryPassword: string;
  action?: string;
};

type Props = {
  open: boolean;
  items: RevealedPassword[];
  onClose: () => void;
  onExportCsv?: () => void;
};

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older / restricted contexts
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  }
}

export function PasswordRevealModal({ open, items, onClose, onExportCsv }: Props) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [banner, setBanner] = useState('');

  if (!open || items.length === 0) return null;

  const flash = (key: string, msg: string) => {
    setCopiedKey(key);
    setBanner(msg);
    window.setTimeout(() => {
      setCopiedKey((cur) => (cur === key ? null : cur));
    }, 2000);
  };

  const copyOne = async (row: RevealedPassword) => {
    const ok = await copyText(row.temporaryPassword);
    flash(row.email, ok ? `Copied password for ${row.email}` : 'Could not copy — select the password manually');
  };

  const copyAll = async () => {
    const block = items.map((r) => `${r.email}\t${r.temporaryPassword}`).join('\n');
    const ok = await copyText(block);
    flash('__all__', ok ? 'Copied all email + password pairs' : 'Could not copy');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="card w-full max-w-lg shadow-xl p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="password-reveal-title"
        aria-modal="true"
      >
        <div>
          <h2 id="password-reveal-title" className="text-lg font-semibold text-navy">
            New password{items.length > 1 ? 's' : ''} ready
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Saved for {items.length} user{items.length > 1 ? 's' : ''}. Copy now — plaintext is not stored after you
            close this window.
          </p>
        </div>

        {banner && (
          <p className="rounded-md bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-medium text-amber-900">
            {banner}
          </p>
        )}

        <ul className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-lg">
          {items.map((row) => (
            <li key={row.email} className="flex flex-wrap items-center gap-2 px-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <div className="font-medium text-navy truncate">{row.fullName}</div>
                <div className="text-xs text-slate-500 font-mono truncate">{row.email}</div>
                <div className="mt-1 font-mono text-sm font-semibold text-amber-900 tracking-wide">
                  {row.temporaryPassword}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary text-xs shrink-0"
                onClick={() => copyOne(row)}
              >
                {copiedKey === row.email ? 'Copied' : 'Copy'}
              </button>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-2 justify-end">
          {items.length > 1 && (
            <button type="button" className="btn-secondary text-sm" onClick={copyAll}>
              {copiedKey === '__all__' ? 'Copied all' : 'Copy all'}
            </button>
          )}
          {onExportCsv && (
            <button type="button" className="btn-secondary text-sm" onClick={onExportCsv}>
              Export CSV
            </button>
          )}
          <button type="button" className="btn-primary text-sm" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
