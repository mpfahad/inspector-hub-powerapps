import type { Job } from '../../lib/api';
import {
  assigneesMissingEmail,
  buildAssignMailto,
  openAssignMailto,
  type MailInspector,
} from '../../lib/assignEmail';

type Props = {
  job: Job;
  /** One or more open assignees — always one envelope; To gets every email on file. */
  inspectors: MailInspector | MailInspector[];
  className?: string;
  /** Compact icon-only control for cards */
  compact?: boolean;
};

function EnvelopeIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4 6h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
      <path d="m22 8-10 7L2 8" />
    </svg>
  );
}

/** Opens the default mail app (set Classic Outlook as default for mailto). */
export function EmailInspectorButton({ job, inspectors, className = '', compact = true }: Props) {
  const list = Array.isArray(inspectors) ? inspectors : [inspectors];
  const href = buildAssignMailto(job, list);
  const missing = assigneesMissingEmail(list);
  const withEmail = list.length - missing.length;

  if (!href || withEmail === 0) {
    const tip =
      list.length === 0
        ? 'No assignees'
        : list.length === 1
          ? `${list[0].name} has no email on file`
          : 'No team emails on file';
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-400 opacity-60 ${
          compact ? 'h-7 w-7' : 'gap-1.5 px-2.5 py-1.5 text-xs'
        } ${className}`}
        title={tip}
        aria-label={tip}
      >
        <EnvelopeIcon />
        {!compact && <span>No email</span>}
      </span>
    );
  }

  const title =
    list.length === 1
      ? `Email ${list[0].name} (opens your default mail app)`
      : missing.length > 0
        ? `Email team (${withEmail} of ${list.length} have email; ${missing.map((m) => m.name).join(', ')} missing)`
        : `Email all ${list.length} team members`;

  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center rounded-md border border-amber-200 bg-white text-amber-800 hover:bg-amber-50 hover:border-amber-400 ${
        compact ? 'h-7 w-7' : 'gap-1.5 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide'
      } ${className}`}
      title={title}
      aria-label={`Email assignees about ${job.ref}`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openAssignMailto(href);
      }}
    >
      <EnvelopeIcon />
      {!compact && <span>{list.length > 1 ? 'Email team' : 'Email'}</span>}
    </button>
  );
}
