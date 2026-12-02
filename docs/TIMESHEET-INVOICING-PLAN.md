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

## 4. CM-046 — Invoice page + tracker upload

### 4.1 Nav / UI

- Per-department: `/d/:deptCode/invoicing` (or under a single **Invoicing** nav item in the dept workspace).
- Table of jobs in that department (default: Closed + Active as agreed at build; recommend **Closed** primary + filter for others).
- Columns (minimum): Job ref | Title | Client | Dept | Status chip | Invoice # (if any) | Updated | Notes
- Colour coding by status (same palette idea as before):

| Status | Colour | Meaning |
|--------|--------|---------|
| `NotInvoiced` | slate | Default; **also** any in-scope job missing from the uploaded tracker |
| `Ready` | amber | In tracker as ready |
| `Submitted` | blue | Sent / with finance |
| `Invoiced` | green | Invoiced |
| `Paid` | teal | Paid |
| `OnHold` | orange | On hold |
| `Rejected` / `Disputed` | red | Problem |

Exact status vocabulary should match the Accounts tracker sample when provided.

### 4.2 Upload behaviour

1. Accounts uploads CSV/XLSX tracker (store under configurable `documents/invoice-imports/`).
2. Required columns (proposed): `jobRef`, `status`; optional: `department`, `invoiceNo`, `invoiceDate`, `amount`, `currency`, `notes`.
3. Match `jobRef` to existing `Job.ref` (dept ACL: only update jobs the user can access).
4. For each matched row → set job invoice status (+ history).
5. **After import (for that dept scope):** every in-scope job **not** listed in the upload file → set / leave **`NotInvoiced`**.
   - Clarify at build: “in-scope” = all Closed jobs in dept, or all Open+Closed. **Recommendation:** Closed jobs in the active department.
6. Unknown job refs in file → error report (do not create jobs).
7. Re-upload = full refresh for that scope (tracker is authoritative for listed rows; unlisted → NotInvoiced).

### 4.3 Job flag

`Job.invoiceState` (or equivalent) is updated **only** from the tracker upload (and the “not in tracker → NotInvoiced” rule). No derivation from in-app timesheets.

### 4.4 Daily email (kept)

Digest of jobs still `NotInvoiced` / `Ready` / `OnHold` (configurable), once SMTP exists.

### 4.5 File storage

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
| **B** | CM-046: Invoicing nav/page per dept; job invoice fields + colour table |
| **C** | Tracker upload + “not in file → NotInvoiced” + history + documents folder |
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

## 8. Open / waiting

1. Sample **Accounts tracker** file (job ref, dept, status, …).  
2. Confirm in-scope jobs for “not in tracker → NotInvoiced” (recommend: **Closed** in that dept).  
3. SMTP settings when ready for live assign emails.
