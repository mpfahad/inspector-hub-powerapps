# Inspection Hub — Technical Overview (Mockup Version)

**Product name:** Inspection Hub (Applus Velosi)  
**Release stage:** **Mockup / requirements-alignment pilot** — not a production system  
**Document date:** 2026-12-22

> **Status notice**  
> Inspection Hub is currently running as a **mockup version**. Its purpose is to let a small group of users try the screens and workflows so the business requirements can be confirmed **before** a production build is approved.  
> Access is limited to **a couple of nominated users in each department**. Data entered during the pilot is **test data**. It is not the system of record for operations, payroll, or invoicing.

---

## 1. Purpose of the mockup

| Goal | What it means |
|------|---------------|
| Align requirements | Users try real-looking screens and flows, then confirm, correct, or reject each requirement |
| Reduce rework | Gaps are found while changes are cheap, before production investment |
| Validate workflow fit | Check the job → assign → track → timesheet → invoice-status flow against how each department actually works |
| Capture change requests | Feedback is logged as numbered change items (CM-xxx) and prioritised |
| Inform production scope | Agreed features become the baseline for the production build; rejected items are dropped |

**What the mockup is not**

- Not a live operational system; existing processes and spreadsheets remain the official record
- Not connected to ERP, payroll, HRIS, or email servers
- Not sized, hardened, or supported for company-wide production use

---

## 2. Pilot access model

| Item | Mockup setting |
|------|----------------|
| Who has access | A couple of nominated users per department (typically a Coordinator and/or Manager) |
| Admin | Product owner / IT for user setup and resets |
| Finance | One nominated Finance user to test the invoice tracker flow |
| Field inspectors | No login (roster managed by staff, as in the target design) |
| Account type | Local email + password issued by Admin; reset from Settings |
| Department scope | Each pilot user sees only their assigned department(s) |

```mermaid
flowchart LR
  subgraph depts [Departments]
    L["Lifting - 2 pilot users"]
    R["Rigs - 2 pilot users"]
    N["NDT - 2 pilot users"]
    O["Mechanical / Electrical - 2 pilot users each"]
  end
  F["Finance - 1 pilot user"]
  A["Admin / product owner"]
  M["Inspection Hub mockup"]
  L --> M
  R --> M
  N --> M
  O --> M
  F --> M
  A -->|"users, resets, config"| M
```

---

## 3. Requirements-alignment loop

```mermaid
flowchart TD
  A[Pilot user tries a workflow in the mockup] --> B[Feedback: works / missing / wrong]
  B --> C[Logged as change request CM-xxx]
  C --> D{Product owner review}
  D -->|Agreed| E[Mockup updated]
  D -->|Rejected or deferred| F[Recorded with reason]
  E --> G[User re-tests]
  G --> H{Requirement confirmed?}
  H -->|Yes| I[Added to production baseline]
  H -->|No| B
  F --> J[Out of production scope or later phase]
```

All decisions are recorded in `CHANGE-MANAGER.md`, including implemented, rejected, and not-yet-built items. That register is the traceable link between pilot feedback and the production scope.

---

## 4. What pilot users can try

Department-centric web app for **field inspection operations** in Qatar:

- Plan and track inspection **jobs** (board, list, map); the map pins each job at its own site
- **Assign** inspectors with cert / QE rules; Outlook **mailto** on assign
- **Planner**, leave, competency, reports
- **What's new** banner and bell notification after each update
- **Activity logs** (auto from schedule using Est. hours; productive default 100%)
- **DOCX timesheet** fill/print/mailto from job data (placeholders)
- **Finance** invoice tracker upload + per-department invoicing status

### End-to-end flow being validated

```mermaid
flowchart LR
  subgraph plan [Plan]
    A[Coordinator creates job] --> B[Dept workspace: client location dates job type Est hours]
  end
  subgraph assign [Assign]
    B --> C[Assign inspector team]
    C --> D[Outlook mailto job ref]
    C --> E[Job Active]
    E --> F[Auto activity logs from schedule]
  end
  subgraph deliver [Deliver]
    F --> G[Manual log edits optional]
    G --> H{Complete}
    H -->|Manual or auto on end date| I[Job Closed]
  end
  subgraph commercial [Commercial]
    I --> J[Print DOCX timesheet from template]
    J --> K[Mailto timesheet file]
    I --> L[Finance uploads invoice CSV]
    L --> M[Per-dept Invoicing status]
  end
```

### Job lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft: Create job
  Draft --> Active: Assign inspector
  Active --> Active: Activity logs / edits
  Active --> Closed: Complete or auto-complete on end date
  Draft --> Cancelled: Cancel
  Active --> Cancelled: Cancel
  Closed --> [*]
```

---

## 5. Feature status in the mockup

| Area | Mockup status | Notes for reviewers |
|------|---------------|---------------------|
| Department workspaces | Working | Confirm menu, naming, and department split |
| Jobs board / list / map | Working | Confirm fields, statuses, and filters |
| Assign + certs / QE rules | Working | Confirm eligibility rules per department |
| Assign email | Mailto only | Automatic email (SMTP) not connected in mockup |
| Planner / leave / competency | Working | Confirm capacity rules |
| Planner quick schedule | Working | Click / drag an inspector's days to add them to a job or create a short job |
| Location pick-list, day counts, inspector search | Working | Confirm seed locations with TPI |
| Jobs map at job site | Working | Optional site coordinates per job and pin per location; client offices are an optional layer. Confirm site pins with TPI |
| What's new notice | Working | Banner + bell after each update; email bulletin sent separately |
| Cancelled jobs (board + Reports) | Working | Excluded from utilization |
| Monthly / unit-rate billing | Not built | Deferred (CM-057, CM-064) |
| Activity logs | Working | Auto hours from Est. hours; productive 100% by default |
| Timesheet templates (DOCX) | Working | Upload a real template to confirm placeholder fit |
| PDF templates | Not in mockup | Deferred |
| Finance invoice tracker | Working (CSV) | Confirm column names and status values with Accounts |
| Daily invoice digest email | Not in mockup | Needs SMTP |
| Report Making job type | Not built | Logged as CM-055, pending confirmation |
| Single sign-on (Entra ID) | Not in mockup | Schema ready; local logins used for pilot |

---

## 6. Mockup environment (technical)

| Layer | Mockup choice | Production consideration |
|-------|---------------|--------------------------|
| Frontend | React 19, Vite, TypeScript, Tailwind | Retain |
| Backend | Express 5, TypeScript | Retain or re-host per IT standard |
| Database | SQLite (single file) | Move to managed SQL (e.g. SQL Server / PostgreSQL) |
| Files | Local `documents/` folder | Network share or managed storage with backup |
| Auth | Local email/password, JWT cookie | Microsoft Entra ID single sign-on |
| Email | Outlook mailto (user clicks Send) | SMTP / Graph automatic sending |
| Hosting | Single Docker host | IT-managed hosting, monitoring, backup |
| Users | A couple per department | All departments, role-based |

```mermaid
flowchart TB
  Pilot["Pilot users - browser"]
  SPA["Inspection Hub web UI :5180"]
  API["API :4100"]
  DB[("SQLite - test data")]
  Docs[("documents/ - templates, CSV imports")]
  Outlook["Outlook mailto"]
  Pilot --> SPA
  SPA -->|"auth cookie /api"| API
  API --> DB
  API --> Docs
  SPA -.->|"assign + timesheet"| Outlook
```

| Service | Port |
|---------|------|
| Web UI | 5180 |
| API | 4100 |

---

## 7. Roles available in the mockup

| Role | Pilot use |
|------|-----------|
| **Coordinator** | Create and assign jobs, log activity, print timesheets for their department |
| **Manager** | Same as Coordinator, plus leave approval |
| **Finance** | Upload invoice tracker; view invoicing status |
| **Admin** | Set up pilot users and departments; reset passwords |

Each user only sees the departments assigned to them. Employee cost (CTC) is visible to Admin only.

---

## 8. Data handling during the pilot

| Data type | Pilot rule |
|-----------|------------|
| Jobs, assignments, logs | Test or sample entries; may be wiped between rounds |
| Inspector roster | Imported from current lists to make the mockup realistic |
| Clients, rates, prices | Indicative values for testing screens |
| Personal / cost data | Limited to the pilot group; CTC restricted to Admin |
| Uploaded templates / CSVs | Stored locally for testing only |

The mockup database is **not** backed up as an official record and **may be reset** at any time. Do not rely on it for real commercial or HR decisions.

---

## 9. Exit criteria: mockup → production

The mockup phase ends when:

1. Each pilot department has signed off its core workflow (job → assign → complete → timesheet).
2. Finance has confirmed the invoice tracker columns and status values using a real sample file.
3. Open change requests are agreed, rejected, or deferred with a recorded decision.
4. IT has agreed the production hosting, database, single sign-on, and email approach.
5. Data migration rules for roster, clients, and job types are agreed.

```mermaid
flowchart LR
  A[Mockup pilot] --> B[Requirements signed off]
  B --> C[Production design + IT approval]
  C --> D[Production build]
  D --> E[UAT with wider users]
  E --> F[Go-live]
```

---

## 10. Change log reference

| ID | Status | Summary |
|----|--------|---------|
| CM-045 | In progress | Assign Outlook mailto (SMTP later) |
| CM-046 | Implemented in mockup | Finance role + invoice tracker + dept invoicing |
| CM-047–050 | Implemented in mockup | Applus theme, dark mode, inspector tabs, polish |
| CM-051 | Rejected | In-app timesheet-ref invoicing hub |
| CM-053 | Implemented in mockup | Auto logs from Est. hours |
| CM-054 | Implemented in mockup | Productive default 100% |
| CM-055 | Not built | Report Making job type |
| CM-056 | Implemented in mockup | DOCX timesheet templates + job print/mailto |
| CM-057, CM-064 | Deferred | Monthly and unit-rate billing |
| CM-058, CM-065 | Rejected | TPI department setup; email envelope for TPI |
| CM-059–063 | Implemented in mockup | Location pick-list, day counts, inspector search, cancelled jobs in reports, planner quick schedule |
| CM-066 | Implemented in mockup | Job type rate is the billable rate; team-total Price |
| CM-067 | Implemented in mockup | Allocated hours split across the team |
| CM-068 | Implemented in mockup | Map pins at job location; optional site coordinates |
| CM-069 | Implemented in mockup | What's new banner + bell notification + email bulletin |

Full register: `CHANGE-MANAGER.md`.

---

*Mockup version for requirements alignment. Limited pilot access. Not a production system.*
