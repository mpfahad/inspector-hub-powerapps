import type { Job } from '../../lib/api';
import { buildAssignMailto } from '../../lib/assignEmail';

type Props = {
  job: Job;
  inspector: { name: string; email?: string | null; employeeNo?: string };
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

/** Opens Outlook / default mail client with job details and inspector email pre-filled. */
export function EmailInspectorButton({ job, inspector, className = '', compact = true }: Props) {
  const href = buildAssignMailto(job, inspector);
  const hasEmail = Boolean(inspector.email?.trim());

  if (!hasEmail || !href) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md border border-slate-200 text-slate-400 opacity-60 ${
          compact ? 'h-7 w-7' : 'gap-1.5 px-2.5 py-1.5 text-xs'
        } ${className}`}
        title={`${inspector.name} has no email on file`}
        aria-label={`${inspector.name} has no email on file`}
      >
        <EnvelopeIcon />
        {!compact && <span>No email</span>}
      </span>
    );
  }

  return (
    <a
      href={href}
      className={`inline-flex items-center justify-center rounded-md border border-amber-200 bg-white text-amber-800 hover:bg-amber-50 hover:border-amber-400 ${
        compact ? 'h-7 w-7' : 'gap-1.5 px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide'
      } ${className}`}
      title={`Email ${inspector.name} in Outlook`}
      aria-label={`Email ${inspector.name} about ${job.ref}`}
      onClick={(e) => {
        e.stopPropagation();
      }}
    >
      <EnvelopeIcon />
      {!compact && <span>Email</span>}
    </a>
  );
}
