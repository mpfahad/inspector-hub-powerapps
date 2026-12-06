import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type InvoiceJobRow } from '../lib/api';
import { useDepartment } from '../context/DepartmentContext';

const STATE_CLASS: Record<string, string> = {
  NotInvoiced: 'bg-slate-100 text-slate-700',
  Ready: 'bg-amber-100 text-amber-900',
  Submitted: 'bg-blue-100 text-blue-800',
  Invoiced: 'bg-green-100 text-green-800',
  Paid: 'bg-teal-100 text-teal-900',
  OnHold: 'bg-orange-100 text-orange-900',
  Rejected: 'bg-red-100 text-red-800',
  Disputed: 'bg-red-100 text-red-800',
};

export function InvoicingPage() {
  const { department } = useDepartment();
  const [rows, setRows] = useState<InvoiceJobRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!department) return;
    setLoading(true);
    api
      .invoiceJobs({ departmentId: department.id })
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load'))
      .finally(() => setLoading(false));
  }, [department?.id]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.invoiceState] = (c[r.invoiceState] ?? 0) + 1;
    return c;
  }, [rows]);

  if (!department) return <p className="p-6 text-sm text-slate-500">Select a department.</p>;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-navy">Invoicing</h1>
        <p className="text-sm text-slate-500 mt-1">
          Status comes from Finance tracker upload (Settings). Closed jobs missing from the file show as Not
          invoiced.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        {Object.entries(counts).map(([k, n]) => (
          <span key={k} className={`rounded-full px-2.5 py-1 font-medium ${STATE_CLASS[k] ?? 'bg-slate-100'}`}>
            {k}: {n}
          </span>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Job ref</th>
                <th className="px-3 py-2">Title</th>
                <th className="px-3 py-2">Client</th>
                <th className="px-3 py-2">End</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Invoice #</th>
                <th className="px-3 py-2">Updated</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">
                    <Link className="text-amber-800 font-medium hover:underline" to={`/d/${department.code}/jobs/${r.id}`}>
                      {r.ref}
                    </Link>
                  </td>
                  <td className="px-3 py-2 max-w-[14rem] truncate">{r.title}</td>
                  <td className="px-3 py-2">{r.clientName}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{r.endDate}</td>
                  <td className="px-3 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATE_CLASS[r.invoiceState] ?? ''}`}>
                      {r.invoiceState}
                    </span>
                  </td>
                  <td className="px-3 py-2">{r.invoiceNo ?? '—'}</td>
                  <td className="px-3 py-2 text-xs text-slate-500">
                    {r.invoiceUpdatedAt ? r.invoiceUpdatedAt.slice(0, 10) : '—'}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    No jobs in this department yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
