# Timesheet & Invoicing — requirements & implementation plan

**Status:** Under review (not built)  
**Change IDs:** CM-051 (primary), CM-046 superseded for approach  
**Logged:** 2026-12-02  
**Requester:** Stakeholder (Fahad)

---

## 1. Problem today (audit)

| Area | Current state | Gap |
|------|---------------|-----|
| **Nav / IA** | Timesheet generator buried at bottom of **Jobs** (`#timesheet`). Legacy `/timesheets` redirects there. No Invoicing UI. | Need a first-class **Timesheets & Invoicing** workspace. |
| **Generate** | Staff pick inspector + period → preview / PDF / persist `Timesheet` + lines from `ActivityLog`. | Only one flavour (employee + period). No client-scoped sheet. No uploaded Word/Excel template with placeholders. |
| **Refs** | `Timesheet.ref` already unique. PDF prints ref. | Keep & strengthen (type prefix, immutable after issue, audit events). |
| **Templates** | Hard-coded PDFKit layout in `server/src/routes/timesheets.ts`. | Need **uploaded templates** (type 1 & type 2) with `{{placeholders}}`. |
| **Invoice** | CM-046 proposed `Job.invoicedAt` on Closed jobs + daily email. | **Superseded:** track invoicing against **timesheet refs**, via **status upload**, colour-coded table. |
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
4. Dept-scoped: live under `/d/:deptCode/timesheets` (and `/…/invoicing` or tab query). Shared module, filtered by active department ACL.

### 2.2 Timesheet types (selectable)

| Type | Code | Meaning | Typical scope |
|------|------|---------|----------------|
| **1. Full employee** | `EMP` | One inspector’s hours for a period (all clients/jobs in range). | Period + inspector |
| **2. Employee × client** | `EMP_CLIENT` | Same inspector, **one client** only (activity lines for that client’s jobs). | Period + inspector + client |

UI: segmented control **Full employee** | **Employee–client** before filters. Changing type clears incompatible fields and switches the active template.

### 2.3 Templates with placeholders

1. Admin/Manager uploads **one active template per type** (and optionally per department later — v1 = global per type).
2. Supported format for v1: **DOCX** and/or **XLSX** (decide in build; recommend **XLSX first** for tabular timesheets, DOCX if letterhead required — support both if libraries stay lean).
3. Placeholder catalogue (documented on upload screen), e.g.:
   - `{{ref}}`, `{{inspector_name}}`, `{{employee_no}}`, `{{department}}`
   - `{{period_start}}`, `{{period_end}}`, `{{generated_at}}`, `{{generated_by}}`
   - `{{client_name}}`, `{{client_code}}` (type 2 only; blank/N/A on type 1)
   - `{{total_hours}}`, `{{total_productive_hours}}`
   - Line table markers: `{{#lines}}` … `{{log_date}}` `{{job_ref}}` `{{client}}` `{{hours}}` `{{productive_hours}}` `{{description}}` `{{/lines}}`
4. Download **blank sample template** with placeholders pre-filled as labels.
5. Generate = fill template → downloadable file + persisted timesheet row (same ref).
6. Fallback: if no template uploaded, keep current PDFKit output so ops never block.

### 2.4 Unique ref + audit / traceability

1. Ref format (proposed): `TS-{TYPE}-{YYYYMM}-{SEQ}` e.g. `TS-EMP-202611-0042`, `TS-EMPC-202611-0043`.
2. Immutable after create (no silent overwrite of same period; regenerate = **new ref** + link `supersedesRef` optional).
3. Persist: type, inspectorId, clientId (nullable), period, totals, templateVersionId, generatedByEmail, file hash/path if stored.
4. `AuditEvent` (or dedicated `TimesheetAudit`) for: `timesheet.generated`, `timesheet.downloaded`, `timesheet.template_uploaded`, `invoice_status.imported`, `invoice_status.updated`.
5. UI: detail drawer — metadata, line list, invoice status history, audit trail.

### 2.5 Invoicing (timesheet-based)

1. Every generated timesheet starts **Not invoiced** (or `None`).
2. Staff upload an **invoice status table** (CSV/XLSX) containing at least:
   - `timesheetRef` (required, must match existing ref)
   - `status` (required) — controlled vocabulary
   - optional: `invoiceNo`, `invoiceDate`, `amount`, `currency`, `notes`, `updatedBy`
3. Upsert into invoice tracking table keyed by timesheet ref; colour-coded status in Invoicing grid.
4. Proposed statuses + colours:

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

### 2.6 Explicit non-goals (v1)

- Job-level `invoicedAt` toggle from CM-046 (superseded; can revisit as secondary signal later).
- Inspector self-service portal for invoice status.
- Automatic ERP/finance API push.
- Daily email of uninvoiced items (nice-to-have Phase 2; was in CM-046).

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

## 9. Open decisions (confirm before build)

1. **Template format priority:** XLSX only for v1, or XLSX + DOCX?
2. **Nav scope:** under each department (`/d/:code/…`) only, or also a global Shared link?
3. **File storage:** DB blob vs disk/volume path (Docker volume needed for live)?
4. **CM-046 daily email:** drop for now or keep as Phase E optional?
5. Please upload/share **sample** full-employee + employee-client templates and a **sample invoice-status** sheet so placeholders and status vocabulary match finance reality.

---

## 10. Effort (planning estimate)

| Phase | Hours (est.) | Cost @ 50 QAR/h |
|-------|-------------:|----------------:|
| A Shell + move UI | 3–4 | 150–200 |
| B Dual type + refs | 4–6 | 200–300 |
| C Templates fill | 8–12 | 400–600 |
| D Invoicing import | 6–8 | 300–400 |
| E Audit / polish | 2–3 | 100–150 |
| **Total** | **≈ 23–33 h** | **≈ 1,150–1,650 QAR** |

Actuals go in `CHANGE-MANAGER-EFFORT.md` when implemented.
