# Timesheet & Invoicing — requirements & implementation plan

**Status:** Under review (not built — waiting on sample templates / status sheet)  
**Change IDs:** CM-051 (primary); CM-046 **merged** (job flag + daily email, auto-derived)  
**Logged:** 2026-12-02  
**Decisions locked:** 2026-12-02 (updated same day — keep email; auto job flag)  
**Requester:** Stakeholder (Fahad)

---

## 1. Problem today (audit)

| Area | Current state | Gap |
|------|---------------|-----|
| **Nav / IA** | Timesheet generator buried at bottom of **Jobs** (`#timesheet`). Legacy `/timesheets` redirects there. No Invoicing UI. | Need a first-class **Timesheets & Invoicing** workspace. |
| **Generate** | Staff pick inspector + period → preview / PDF / persist `Timesheet` + lines from `ActivityLog`. | Only one flavour (employee + period). No client-scoped sheet. No uploaded Word/Excel template with placeholders. |
| **Refs** | `Timesheet.ref` already unique. PDF prints ref. | Keep & strengthen (type prefix, immutable after issue, audit events). |
| **Templates** | Hard-coded PDFKit layout in `server/src/routes/timesheets.ts`. | Need **uploaded templates** (type 1 & type 2) with `{{placeholders}}`. |
| **Invoice** | CM-046 proposed manual job `invoicedAt` + daily email. | **Merged:** status upload on **timesheet refs**; **job invoiced flag derived automatically**; **keep daily email**. |
| **ACL** | Timesheet APIs already dept-scoped for staff. | New hub must stay under dept ACL + Manager/Coordinator/Admin. |
| **Audit** | `AuditEvent` exists; timesheet generate only stores `generatedByEmail`. | Need generate / regenerate / template change / invoice-status import events, queryable by timesheet ref. |

---

## 2. Requirements (logged)

### 2.1 Information architecture

1. New staff section: **Timesheets & Invoicing** (single nav entry).
2. Inside it, two clear tabs (or left sub-nav):
   - **Timesheets** — generate, preview, history, download.
   - **Invoicing** — status table keyed by timesheet ref; CSV/XLSX status upload.
3. Remove timesheet block from Jobs page (Jobs stays board → map only). Keep a small link “Open timesheets” if useful.
4. **Per-department only:** live under `/d/:deptCode/timesheets` (tabs: Timesheets | Invoicing). No global Shared nav link. ACL = active department.

### 2.2 Timesheet types (selectable)

| Type | Code | Meaning | Typical scope |
|------|------|---------|----------------|
| **1. Full employee** | `EMP` | One inspector’s hours for a period (all clients/jobs in range). | Period + inspector |
| **2. Employee × client** | `EMP_CLIENT` | Same inspector, **one client** only (activity lines for that client’s jobs). | Period + inspector + client |

UI: segmented control **Full employee** | **Employee–client** before filters. Changing type clears incompatible fields and switches the active template.

### 2.3 Templates with placeholders

1. Admin/Manager uploads **one active template per type per department** (dept workspace owns its templates).
2. **Format (locked): DOCX only** for timesheet fill/download. Invoice **status** import stays CSV/XLSX (data table, not a letterhead doc).
3. Placeholder catalogue (documented on upload screen), e.g.:
   - `{{ref}}`, `{{inspector_name}}`, `{{employee_no}}`, `{{department}}`
   - `{{period_start}}`, `{{period_end}}`, `{{generated_at}}`, `{{generated_by}}`
   - `{{client_name}}`, `{{client_code}}` (type 2 only; blank/N/A on type 1)
   - `{{total_hours}}`, `{{total_productive_hours}}`
   - Line table markers: `{{#lines}}` … `{{log_date}}` `{{job_ref}}` `{{client}}` `{{hours}}` `{{productive_hours}}` `{{description}}` `{{/lines}}`
4. Download **blank sample template** with placeholders pre-filled as labels.
5. Generate = fill DOCX template → downloadable `.docx` + persisted timesheet row (same ref).
6. Fallback: if no template uploaded for that dept+type, keep current PDFKit output so ops never block (until templates arrive).
7. **File storage (locked):** configurable root path via env (e.g. `DOCUMENT_ROOT` / `IRPPMS_DOCUMENTS_DIR`).  
   - **Now:** app `documents/` folder with subfolders, e.g. `documents/timesheets/`, `documents/templates/`, `documents/invoice-imports/`.  
   - **Later:** point the same env at a mapped network drive without code changes.  
   - Never hard-code drive letters in source; only the env default points at `./documents`.

### 2.4 Unique ref + audit / traceability

1. Ref format (proposed): `TS-{TYPE}-{YYYYMM}-{SEQ}` e.g. `TS-EMP-202611-0042`, `TS-EMPC-202611-0043`.
2. Immutable after create (no silent overwrite of same period; regenerate = **new ref** + link `supersedesRef` optional).
3. Persist: type, inspectorId, clientId (nullable), period, totals, templateVersionId, generatedByEmail, file hash/path if stored.
4. `AuditEvent` (or dedicated `TimesheetAudit`) for: `timesheet.generated`, `timesheet.downloaded`, `timesheet.template_uploaded`, `invoice_status.imported`, `invoice_status.updated`.
5. UI: detail drawer — metadata, line list, invoice status history, audit trail.

### 2.5 Invoicing (timesheet-based) + automatic job flag

**Source of truth:** uploaded status file keyed by **timesheet ref** (colour table on Invoicing tab).

1. Every generated timesheet starts **NotInvoiced**.
2. Staff upload an **invoice status table** (CSV/XLSX) containing at least:
   - `timesheetRef` (required, must match existing ref)
   - `status` (required) — controlled vocabulary
   - optional: `invoiceNo`, `invoiceDate`, `amount`, `currency`, `notes`, `updatedBy`
3. Upsert into invoice tracking table keyed by timesheet ref; colour-coded status in Invoicing grid.
4. Proposed timesheet statuses + colours:

| Status | Colour | Meaning |
|--------|--------|---------|
| `NotInvoiced` | slate / grey | Default after generate |
| `Ready` | amber | Pack ready to invoice |
| `Submitted` | blue | Sent to finance / client |
| `Invoiced` | green | Invoice issued |
| `Paid` | teal | Payment received |
| `OnHold` | orange | Blocked |
| `Rejected` / `Disputed` | red | Problem |

5. Unknown refs in upload → error rows report (do not invent timesheets).
6. Re-upload updates status + appends history (who/when/file name).
7. Filters: status, period, inspector, client, dept; export current table.

#### How Closed jobs get invoiced / not — **automatically**

Timesheets are built from **job activity**. Each generated sheet must retain **which jobs** it covers (not only text in the description):

- Prefer **`TimesheetLine.jobId`** (FK) on every line copied from `ActivityLog.jobId`.
- Emp / Emp–client sheets can span multiple jobs; job ↔ timesheet is **many-to-many via lines**.

After each status import (and on generate), recompute for every **affected Closed job**:

| Job commercial flag | Rule |
|---------------------|------|
| **NotInvoiced** | No timesheet lines for this job yet, **or** none of the covering timesheets are `Invoiced`/`Paid`. |
| **PartiallyInvoiced** | Some covering timesheets are `Invoiced`/`Paid`, but not all (or some hours still on NotInvoiced/Ready/Submitted/OnHold/Rejected). |
| **Invoiced** | **All** timesheets that include lines for this job are `Invoiced` or `Paid` (and the job has at least one such timesheet). |

Implementation options (pick at build; recommend **A**):

- **A — Cached on Job:** `Job.invoiceState` + `invoiceStateUpdatedAt` updated by `recomputeJobInvoiceState(jobIds)` after import/generate. Fast board filters/badges.
- **B — Computed only:** derive in API when listing Closed jobs. Simpler writes, heavier reads.

**No manual “Mark invoiced” on the job** as the primary path — the upload drives timesheets, timesheets drive the job flag. Optional Admin override can be a later escape hatch if finance needs it.

Jobs board / detail: badge + filter **To invoice** = Closed + (`NotInvoiced` | `PartiallyInvoiced`).

#### Daily email (**kept** — CM-046)

Scheduled digest (configurable SMTP later) listing for each dept (or all):

- Closed jobs not fully `Invoiced`, and/or
- Timesheets still `NotInvoiced` / `Ready` older than N days.

Same underlying data; email is a reminder, not a second status model.

### 2.6 Explicit non-goals (v1)

- Manual job-only invoicing as the main workflow (flag is **derived**).
- Inspector self-service portal for invoice status.
- Automatic ERP/finance API push.

---

## 3. Suggested enhancements (recommended)

1. **Generate guardrails:** warn if period has 0 hours; block duplicate open sheet for same type+inspector(+client)+period unless user confirms “new revision”.
2. **Bulk generate:** multi-select inspectors for type EMP (queue + zip download) — Phase 2.
3. **Template versioning:** keep last N versions; generate records which version was used.
4. **Invoicing KPI strip:** counts by status for active dept; “stale Ready > 14 days”.
5. **Deep links:** from timesheet row → inspector / jobs / activity; from invoice row → timesheet detail.
6. **Settings:** template upload lives under Timesheets tab “Templates” (Admin/Manager), not buried only in Settings — Settings can link there.
7. **Idempotent import:** same file hash + same rows → no duplicate history spam.
8. **Read-only finance role** later — out of scope until requested.

---

## 4. UI placement (wireframe)

```
Sidebar (dept workspace)
  … Jobs | Inspectors | …
  Timesheets & Invoicing   ← NEW (Shared or under dept child links)
  …

Page: Timesheets & Invoicing · {Dept}
┌─────────────────────────────────────────────────────────┐
│ [ Timesheets ]  [ Invoicing ]                           │
├─────────────────────────────────────────────────────────┤
│ TIMESHEETS TAB                                          │
│ Type: ( Full employee | Employee–client )               │
│ Filters: Inspector | [Client if type 2] | Period        │
│ Actions: Preview | Generate & download | Templates…     │
│ History table: Ref | Type | Inspector | Client | Period │
│   | Hours | Invoice status (chip) | Generated | Open    │
├─────────────────────────────────────────────────────────┤
│ INVOICING TAB                                           │
│ Upload status file [CSV template] [Import]              │
│ Table: Ref | Inspector | Client | Period | Status chip  │
│   | Invoice # | Date | Amount | Updated | History       │
│ Colour legend under filters                             │
└─────────────────────────────────────────────────────────┘
```

Jobs page: drop embedded `TimesheetGenerator`; optional text link to hub.

---

## 5. Data model (proposed)

```text
Timesheet (+ existing)
  + kind: Emp | EmpClient
  + clientId: Int?          # required when EmpClient
  + templateVersionId: Int?
  + supersedesRef: String?
  + fileStorageKey: String? # optional stored blob
  + contentHash: String?

TimesheetTemplate
  id, kind, departmentId?, fileName, storageKey, placeholdersDoc,
  uploadedByEmail, createdAt, active: Boolean

TimesheetInvoiceStatus
  id, timesheetId (unique), status, invoiceNo?, invoiceDate?,
  amount?, currency?, notes?, sourceFileName?, updatedByEmail?, updatedAt

TimesheetInvoiceStatusHistory
  id, timesheetId, fromStatus?, toStatus, payloadJson?, sourceFileName?,
  updatedByEmail?, createdAt
```

Reuse `AuditEvent` for high-level actions; history table for status timeline.

---

## 6. API sketch

| Method | Path | Purpose |
|--------|------|---------|
| GET/POST | `/api/timesheet-templates` | List / upload (Manager+) |
| GET | `/api/timesheet-templates/:kind/sample` | Sample file |
| GET/POST | `/api/timesheets` | List / generate (extended body: kind, clientId) |
| GET | `/api/timesheets/:id` | Detail + invoice + audit |
| GET | `/api/timesheets/:id/file` | Filled template download |
| GET | `/api/invoicing` | Grid for dept |
| POST | `/api/invoicing/import` | Multipart CSV/XLSX status upload |
| GET | `/api/invoicing/import-template` | Blank status CSV |

All routes: `authMiddleware` + dept ACL (same patterns as jobs/timesheets today).

---

## 7. Build phases (no big-bang)

| Phase | Deliverable | Exit criteria |
|-------|-------------|---------------|
| **A – Shell** | Nav + routes + empty tabs; move generator UI into Timesheets tab; remove from Jobs | No dead links; ACL OK |
| **B – Dual type** | Emp vs EmpClient filters; client required for type 2; ref prefixes; persist kind/client | Generate both types; history columns |
| **C – Templates** | Upload/sample/fill; fallback PDF | One template each type works E2E |
| **D – Invoicing** | Status model, import, colour table, history | Upload updates chips; bad refs reported |
| **E – Audit polish** | Events, detail drawer, stale KPI | Traceability demo for UAT |

**Do not ship partial Phase D without unique refs stable (B).**

---

## 8. Test plan (before calling done)

- [ ] Nav: only staff see hub; dept switch keeps ACL.
- [ ] Type 1 generate → unique ref → history → download.
- [ ] Type 2 without client blocked; with client only that client’s lines.
- [ ] Template missing → PDF fallback; template present → filled file contains ref + hours.
- [ ] Invoice import: good refs update colours; unknown refs listed as errors; re-import updates history.
- [ ] Dark + light theme: chips, tables, upload panels readable.
- [ ] Jobs page no longer hosts generator; old `/timesheets` redirects to new hub.
- [ ] Regression: activity logs still feed hours; CM-036 auto-logs unchanged.

---

## 9. Decisions (locked 2026-12-02)

| # | Topic | Decision |
|---|--------|----------|
| 1 | Timesheet template format | **DOCX only** |
| 2 | Nav scope | **Per department only** (`/d/:code/timesheets`) |
| 3 | File storage | **Configurable path** — default `documents/` (+ subfolders); later remap via env to a network drive |
| 4 | CM-046 daily email | **Keep** — digest of not-fully-invoiced Closed jobs / stale timesheets (Phase E) |
| 5 | Sample files | **Wait** — do not start build until stakeholder uploads sample DOCX templates (both types) + sample invoice-status sheet |
| 6 | Job invoiced flag | **Yes, automatic** — derived from timesheet invoice statuses via job links on lines (see §2.5) |

---

## 10. Effort (planning estimate)

| Phase | Hours (est.) | Cost @ 50 QAR/h |
|-------|-------------:|----------------:|
| A Shell + move UI | 3–4 | 150–200 |
| B Dual type + refs | 4–6 | 200–300 |
| C Templates fill | 8–12 | 400–600 |
| D Invoicing import + auto job flag | 8–10 | 400–500 |
| E Audit / daily email digest | 3–5 | 150–250 |
| **Total** | **≈ 26–37 h** | **≈ 1,300–1,850 QAR** |

Actuals go in `CHANGE-MANAGER-EFFORT.md` when implemented.

---

## 11. CM-046 — merged into CM-051 (not discarded)

**Original CM-046** asked for:

1. Closed jobs track invoiced / not.
2. Board filter **To invoice**.
3. Daily email of outstanding items.

**How we achieve it now (automatic):**

```text
Activity on Job ──► Timesheet (unique ref, lines linked to jobIds)
                              │
                              ▼
              Upload invoice status file (by timesheet ref)
                              │
                              ▼
              Timesheet commercial status (colour table)
                              │
                              ▼
              Recompute Job.invoiceState (Not / Partial / Invoiced)
                              │
                              ▼
              Jobs board badge + daily email digest
```

Staff do **not** manually tick each job. They upload the finance status file; the app updates timesheets, then rolls up to jobs. Daily email **stays** as the reminder channel once SMTP is configured.

---

## 12. Build gate

**Blocked on:** sample **DOCX** (full employee + employee–client) and sample **invoice status** file.  
When those arrive: update placeholder catalogue to match real labels, then start **Phase A**.
