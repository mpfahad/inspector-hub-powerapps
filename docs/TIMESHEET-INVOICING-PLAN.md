# Assign email + Job invoice tracker — plan

**Status:** Under review (not built — waiting on sample accounts tracker file)  
**Change IDs:** CM-045 (assign email), CM-046 (invoice page + upload); **CM-051 cancelled**  
**Logged / revised:** 2026-12-02  
**Requester:** Stakeholder (Fahad)

> **Note:** There is **no CM-052**. The previous in-system DOCX timesheet + timesheet-ref invoicing plan was **CM-051** — that plan is **cancelled**. This document replaces it.

---

## 1. Agreed end-to-end flow

```text
1. Job assigned to inspector
        │
        ▼
2. System emails inspector (job ref + basics)     ← CM-045
        │
        ▼
3. Inspector prepares timesheet OFFLINE
   and submits to Coordinator                     ← NOT in Inspection Hub
        │
        ▼
4. Coordinator passes pack to Accounts            ← NOT in Inspection Hub
        │
        ▼
5. Accounts maintains a tracker
   (job ref, department, status, …)
        │
        ▼
6. Accounts uploads tracker file into the system  ← CM-046
        │
        ▼
7. Invoice page table updates:
   - rows present in upload → status from file (colour-coded)
   - jobs in scope that are NOT in the tracker → Not Invoiced
```

---

## 2. What is in the system vs out

| Step | In Inspection Hub? |
|------|--------------------|
| Assign inspector | Yes (existing) |
| Email inspector with **job ref** | Yes (to build — CM-045) |
| Inspector timesheet fill / submit | **No** — offline |
| Coordinator → Accounts handoff | **No** — offline |
| Accounts tracker spreadsheet | External; **upload** into Hub |
| Invoice page + colour status | Yes (to build — CM-046) |
| In-app DOCX timesheet generate for invoicing | **Cancelled** (was CM-051) |

Existing Jobs-page timesheet PDF helper (CM-017 era) may remain as an optional ops tool; it is **not** the commercial / invoice source of truth.

---

## 3. CM-045 — email on assign

When an inspector is assigned (create/assign/team slot):

1. Send email to `Inspector.email` including at least:
   - Job **ref**
   - Job title, client, dates, department
   - Short instruction: submit timesheet to your Coordinator (offline process)
2. Also keep in-app staff `Notification` for Coordinators/Managers of that dept (existing pattern).
3. Needs SMTP / env config for live send; UAT can log “would send” if SMTP unset.

---

## 4. CM-046 — Invoice tracker (central upload) + per-dept view

### 4.1 Split: who uploads vs who sees

| Concern | Where | Who |
|---------|--------|-----|
| **Upload** Accounts tracker (cross-dept, one file) | **Settings → Invoice tracker** (global, not inside a dept) | **`Accounts` role** (+ **Admin** break-glass) |
| **View** status for that dept’s jobs | **Inside each department** — dept card / workspace → **Invoicing** | Staff with access to that dept (Coordinator / Manager / Admin; Accounts may view all) |

**Why Settings for upload (recommended):**  
Accounts work is **not** department-scoped — one tracker covers all job refs. Putting upload under Lifting vs Rigs would force the same person into every dept or duplicate uploads. Settings is the existing Admin/ops home; a dedicated **Invoice tracker** card there is the right “one place” for that employee.

**Why a new `Accounts` role (recommended over “only Admin”):**  
- Coordinators/Managers should **see** status in their dept, not own the company tracker.  
- Admin already manages users/depts — finance upload is a different job.  
- New role `Accounts` in Settings user admin: can upload tracker + see invoice data; **cannot** manage users/departments (unless also Admin).  
- Alternative considered and **not preferred:** permission checkbox on any user without a role — harder to explain in UAT and audit (“who is Accounts?”).

Roles after change: `Admin` | `Manager` | `Coordinator` | **`Accounts`** (no Inspector logins — CM-033).

### 4.2 Per-department view (dept card / workspace)

- Each department workspace shows **Invoicing** for **that dept only** (filter `Job.departmentId`).
- Entry: dept sidebar link **Invoicing** and/or summary on the **department home card** (e.g. counts: Not invoiced / Invoiced).
- Table columns (minimum): Job ref | Title | Client | Status chip | Invoice # | Updated | Notes  
  (Dept column optional — already implied by workspace.)
- Colour coding:

| Status | Colour | Meaning |
|--------|--------|---------|
| `NotInvoiced` | slate | Default; **also** Closed jobs missing from the uploaded tracker |
| `Ready` | amber | In tracker as ready |
| `Submitted` | blue | Sent / with finance |
| `Invoiced` | green | Invoiced |
| `Paid` | teal | Paid |
| `OnHold` | orange | On hold |
| `Rejected` / `Disputed` | red | Problem |

Exact status vocabulary should match the Accounts tracker sample when provided.  
Dept page is **read-only** for status (no per-dept upload). Coordinators use it to chase outstanding jobs.

### 4.3 Upload behaviour (Settings — global)

1. `Accounts` (or Admin) opens **Settings → Invoice tracker** → upload CSV/XLSX (stored under configurable `documents/invoice-imports/`).
2. Required columns (proposed): `jobRef`, `status`; optional: `department`, `invoiceNo`, `invoiceDate`, `amount`, `currency`, `notes`.
3. Match `jobRef` → `Job.ref` **across all departments** (uploader is cross-dept by design).
4. Matched rows → set that job’s invoice status (+ history).
5. **After import:** every **Closed** job **not** listed in the file → **`NotInvoiced`** (company-wide Closed set, not one dept).
6. Unknown job refs → error report (do not create jobs).
7. Re-upload = authoritative refresh: listed rows get file status; unlisted Closed → NotInvoiced.

### 4.4 Job flag

`Job.invoiceState` updated **only** from the central tracker upload (+ unlisted → NotInvoiced). No in-app timesheet derivation.

### 4.5 Daily email (kept)

Digest of jobs still `NotInvoiced` / `Ready` / `OnHold` (per dept and/or all), once SMTP exists. Can go to Coordinators (their depts) + Accounts.

### 4.6 File storage

Configurable root (`IRPPMS_DOCUMENTS_DIR` / similar), default `documents/` with subfolders; later remap to network drive.

---

## 5. Cancelled — CM-051

**Cancelled entirely.** Do **not** build:

- Timesheets & Invoicing dual-tab hub driven by in-app DOCX generation  
- Dual timesheet types (EMP / EMP_CLIENT) for invoicing  
- Uploaded DOCX templates with placeholders for commercial timesheets  
- Invoice status keyed by **timesheet** ref  
- Auto job flag derived from timesheet line statuses  

Rationale: timesheet path is offline (inspector → coordinator → accounts); Hub only needs assign email + Accounts tracker upload → invoice table.

---

## 6. Build phases (revised)

| Phase | Deliverable |
|-------|-------------|
| **A** | CM-045: email on assign (job ref + details); SMTP/env; staff notification |
| **B** | Role `Accounts` + Settings user admin; job invoice fields; **per-dept Invoicing** view (+ optional counts on dept card) |
| **C** | **Settings → Invoice tracker** upload (global) + “Closed not in file → NotInvoiced” + history + `documents/` |
| **D** | Daily email digest + polish |

**Build gate:** sample Accounts tracker spreadsheet (columns + status values). Assign-email copy can start earlier if SMTP details are known.

---

## 7. Effort (revised estimate)

| Phase | Hours (est.) | Cost @ 50 QAR/h |
|-------|-------------:|----------------:|
| A Assign email | 3–5 | 150–250 |
| B Invoice page | 4–6 | 200–300 |
| C Tracker upload + rules | 5–8 | 250–400 |
| D Daily email + polish | 2–4 | 100–200 |
| **Total** | **≈ 14–23 h** | **≈ 700–1,150 QAR** |

---

## 8. Decisions (IA — locked direction)

| Topic | Decision |
|-------|----------|
| Upload location | **Settings → Invoice tracker** (global, one place) |
| Who uploads | New role **`Accounts`** (+ Admin override) |
| Who views | Per **department** Invoicing page / card (dept-scoped) |
| Unlisted jobs | All **Closed** jobs not in upload → **NotInvoiced** |

## 9. Open / waiting

1. Sample **Accounts tracker** file (job ref, dept, status, …).  
2. Confirm role name label in UI: **Accounts** vs **Finance** (code can stay `Accounts`).  
3. SMTP settings when ready for live assign emails.
