# Finance invoice tracker + Job timesheet print — plan

**Status:** **Implemented** 2026-12-06 (CM-046 core + CM-056). Daily invoice digest email still deferred (SMTP).  
**Change IDs:** **CM-046**, **CM-056**  
**CM-045:** assign mailto done; SMTP still planned  

---

## Shipped

### CM-046
- `Finance` user role (Settings user admin)
- `Job.invoiceState` (+ invoiceNo / notes / updatedAt)
- **Settings → Invoice tracker**: CSV upload (sample download), Closed not in file → NotInvoiced
- **Per-dept Invoicing** page (`/d/:code/invoicing`)

### CM-056
- Placeholder registry (sample keys seeded; staff can add more)
- Multiple namable DOCX/PDF templates (upload in Settings)
- Sample DOCX with `{{placeholders}}`
- Job detail: print/download + mailto (download files, then Outlook attach)
- Modes: one sheet for date range, or one sheet per day (same inspector)

### Fidelity
DOCX fill replaces `{{token}}` text inside the uploaded package XML only. PDF fill requires AcroForm field names matching placeholder keys (and `pdf-lib`).

---

## Still open
1. CM-046 daily digest email (needs SMTP)
2. Optional: polish multi-file ZIP download for per-day mode
3. CM-045 SMTP auto-send on assign
