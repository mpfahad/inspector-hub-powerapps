# Inspection Hub — Technical Overview

**Product name:** Inspection Hub (Applus Velosi)

Short technical reference for developers and IT. End-user navigation: [`USER GUIDE/Inspection-Hub-User-Guide.md`](./USER%20GUIDE/Inspection-Hub-User-Guide.md).  
**Last updated:** 2026-12-23 (through CM-067; CM-057 / CM-064 deferred).

---

## What it is

Department-centric web app for **field inspection operations** in Qatar:

- Plan and track inspection **jobs** (board, list, map). The map pins each job at its **own site**, with optional coordinates; client offices are an optional layer (CM-068)
- **Assign** inspectors with cert / QE rules; Outlook **mailto** on assign
- **Planner** (click / drag a day to **quick schedule**, CM-063), leave, competency, reports (incl. **Cancelled jobs**, CM-062)
- **Location pick-list** (editable in Settings, with optional pin per place; free text allowed, CM-059 / CM-068); inclusive **day counts** on dates (CM-060); type-to-search **inspector picker**, own department first (CM-061)
- **What's new** banner and bell notification for each release (CM-069)
- **Activity logs** (auto from schedule using Est. hours; productive default 100%)
- **DOCX timesheet** fill/print/mailto from job data (placeholders)
- **Finance** invoice tracker upload + per-dept invoicing status

Field inspectors do **not** sign in (CM-033). Staff manage the roster.

---

## End-to-end flow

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

---

## Job lifecycle (detail)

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

**Product rules**

1. Create job → **New** (Draft / Proposed in pipeline UI).
2. **Assign** → job + assignment **Active** (no inspector accept step).
3. Optional **Requires QE-approved inspector** → only `Inspector.qeApproved` may be assigned.
4. **Auto logs** (CM-053/054): hours = `estimatedHours / (jobDays × assignees)`; productive = hours (100%); narrative `Auto-logged from job schedule`.
5. **Complete** → **Closed** (or **auto-complete** when `autoCompleteOnEndDate` and end date passed).
6. Pipeline UI: **New** · **Active** · **Completed** · **Cancelled** (reason shown; no assign; excluded from utilization and cost report; untouched auto logs removed on cancel — CM-062).
7. **Price** = team total of each member's days × billable rate (job type rate); **allocated hours** split across members by days on site (CM-066 / CM-067).

---

## Timesheet + invoice flow

```mermaid
flowchart LR
  subgraph setup [Settings]
    P[Placeholders registry]
    T[Namable DOCX templates]
  end
  subgraph jobPrint [Job detail]
    S[Select inspector + dates + mode]
    F[Fill placeholders in uploaded DOCX]
    DL[Download / mailto]
  end
  subgraph finance [Finance]
    U[Upload tracker CSV]
    V[Per-dept Invoicing view]
  end
  P --> T --> S --> F --> DL
  U --> V
```

| Piece | Behaviour |
|-------|-----------|
| Templates | DOCX only (PDF deferred); replace `{{token}}` only — layout unchanged |
| Print modes | One sheet for date range, or **one sheet per day** (same inspector) |
| Mailto | Download file(s), then Outlook mailto (attach manually) |
| Invoice tracker | CSV `jobRef,status`; Closed jobs not in file → **NotInvoiced** |
| Daily digest email | Not built yet (needs SMTP) |

Plan detail: [`TIMESHEET-INVOICING-PLAN.md`](./TIMESHEET-INVOICING-PLAN.md).

---

## Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite, TypeScript, Tailwind, React Router, Leaflet |
| Backend | Express 5, TypeScript (`tsx` in dev / Docker) |
| Data | Prisma + SQLite |
| Files | `documents/` (timesheet templates, invoice imports); optional docs root env |
| Auth | Local email/password → JWT httpOnly cookie |
| DOCX fill | `jszip` (placeholder replace in Word XML) |

**Repo layout**

- `app/` — SPA (proxies `/api` → API)
- `server/` — REST API, Prisma, workflow, documents
- `docs/` — guides and change register
- `scripts/` — Word generators, etc.

---

## Architecture

```mermaid
flowchart TB
  Browser["Browser :5180"]
  SPA["React SPA Inspection Hub"]
  API["Express API :4100"]
  DB[(SQLite via Prisma)]
  Docs[(documents/ templates + CSV)]
  Outlook["Outlook mailto"]

  Browser --> SPA
  SPA -->|"auth cookie /api"| API
  API --> DB
  API --> Docs
  SPA -.->|"assign + timesheet"| Outlook
```

```
Browser (5180)
    │  auth cookie
    ▼
Vite / React  ──proxy /api──►  Express API (4100)
                                  │
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
                 Prisma        documents/    boot: promote /
                 SQLite        templates     auto-close /
                               imports       auto-log refresh
```

**Auth:** login sets JWT cookie; middleware reloads user (role + department ACL) from DB each request.  
Entra/AD-ready schema (no OIDC button yet): [`AUTH.md`](./AUTH.md).

---

## Ports & isolation

| Service | Port |
|---------|------|
| Web UI | **5180** |
| API | **4100** |

Auth cookie is isolated from sibling Applus apps. Details: [`PORTS.md`](./PORTS.md).

Health: `GET http://localhost:4100/api/health` → `{ "status": "ok", ... }`

---

## Run locally

```bash
# From repo root (API + UI)
npm install
cd server && cp .env.example .env && npm install && npx prisma db push && npm run db:seed && cd ..
cd app && npm install && cd ..
npm run dev
```

Open http://localhost:5180

| Command | Purpose |
|---------|---------|
| `npm run db:seed` | Full wipe + seed |
| `npm run db:import-roster` | Upsert roster/clients (keep jobs) |
| `npm run db:seed-sample-jobs` | Sample/historical jobs for reports |

Docker: `npm run dev:docker` or `docker compose -f docker-compose.dev.yml up --build`  
Live notes: [`DOCKER-LIVE.md`](./DOCKER-LIVE.md).

---

## Roles & authorization

| Role | Access |
|------|--------|
| **Coordinator** | Dept jobs, assign, planner, reports (non-cost), inspectors, job type billable rates, timesheet print, templates, job locations |
| **Manager** | Same + leave approve |
| **Admin** | All staff + Settings users/depts + CTC/cost + Finance break-glass |
| **Finance** | Invoice tracker upload (Settings); invoicing views; timesheet template config; **not** job create/assign |
| **Inspector** | No staff login (CM-033) — historical role may remain in enum |

| Constant | Roles |
|----------|--------|
| `STAFF_ROLES` | Coordinator, Manager, Admin (ops mutations) |
| `STAFF_PLUS_FINANCE` | + Finance (shell, invoicing, templates) |
| `FINANCE_ROLES` | Finance, Admin (tracker upload) |

Department ACL (`UserDepartmentAccess`): empty = all depts; non-empty = scoped (CM-022 / CM-034).  
Billable rate lives on the **job type** (CM-066; inspector billable removed, superseding CM-052). CTC: Admin only.

---

## Department-centric IA (CM-018+)

1. Home → department cards  
2. Workspace `/d/:deptCode/…` — Dashboard, Jobs, Inspectors, Job types, Planner, Competency, Leave, Reports, **Invoicing**  
3. Shared: Clients, Settings  
4. Theme: Light/Dark (CM-048/050); Applus cream/amber brand (CM-047)

---

## Main API groups

| Prefix | Notes |
|--------|--------|
| `/api/auth` | Login, logout, session |
| `/api/jobs` | CRUD, assign, complete, price, pipeline; Est. hours sync auto-logs |
| `/api/activity-logs` | Create / batch / update / delete |
| `/api/map` | Jobs pinned at the site (`pinSource`: job / site / client), client offices, count of jobs without a pin (CM-068) |
| `/api/reports` | Activity, performance, overdue; **`/costs` Admin only** |
| `/api/inspectors` | Profiles; costs (CTC Admin only) |
| `/api/planner` | Capacity / conflicts; bars follow each assignment's mob/demob dates |
| `/api/locations` | Job location pick-list: list, add, edit name + optional pin, hide, delete (CM-059 / CM-068) |
| `/api/release-notes` | What's new items for the signed-in role (CM-069) |
| `/api/notifications` | Bell notifications (incl. release notes) |
| `/api/timesheets` | Period helper generate / PDF (ops helper, not commercial template) |
| `/api/timesheet-docs` | Placeholders, DOCX templates, fill, mailto-preview (CM-056) |
| `/api/invoicing` | Job invoice list, CSV upload, sample, import history (CM-046) |
| `/api/leave`, `/api/competency`, `/api/dashboard`, `/api/users`, … | Supporting |

Mutating routes generally use Zod. Job mutations use `STAFF_ROLES` (Finance excluded).

---

## Key server / frontend modules

| Path | Responsibility |
|------|----------------|
| `services/jobWorkflow.ts` | Assign, complete, promote, auto-close |
| `services/autoActivityLogs.ts` | Schedule logs from Est. hours; refresh auto rows |
| `services/timesheetDocFill.ts` | DOCX placeholder fill |
| `services/invoiceTracker.ts` | CSV parse + apply invoice states |
| `services/authz.ts` | Roles + department ACL |
| `routes/invoicing.ts` | Finance tracker API |
| `routes/timesheetTemplates.ts` | Templates / fill API |
| `components/timesheets/JobTimesheetPrintPanel.tsx` | Job print/mailto UI |
| `pages/InvoicingPage.tsx` | Per-dept invoice table |
| `components/settings/*` | Tracker + timesheet template + Job locations settings |
| `components/planner/QuickScheduleModal.tsx` | Planner quick schedule: add to open job or create short job (CM-063) |
| `components/jobs/LocationPicker.tsx` | Location type-to-filter picker (CM-059) |
| `components/jobs/TeamSlotsEditor.tsx` | Team rows, inspector search picker, day-count hint (CM-060 / CM-061) |
| `routes/locations.ts` | Location pick-list API; `loadSiteLookup` for map pins |
| `lib/geo.ts` | `resolvePin`: job coords → location pin → client office (approximate); Qatar place-name geocodes |
| `components/jobs/CoordinatesInput.tsx` | Optional site coordinates ("lat, lng" or Google Maps link) on New / Edit job (CM-068) |
| `components/jobs/JobsMapPanel.tsx` | Jobs map: site pins, hollow approximate pins, optional client office rings |
| `services/releaseNotes.ts` | Release list (role-tagged); posts one bell notification per user per release at boot (CM-069) |
| `components/layout/WhatsNewBanner.tsx` | What's new banner above every page; dismissal per browser |

Boot: `promoteAssignedJobsToActive` → auto-close → refresh open-job auto logs; seed placeholders + sample DOCX template; seed job locations (with pins); one-time clear of job coordinates copied from the client (CM-068); post release-note notifications (CM-069).

---

## Data highlights (Prisma)

Core: `User`, `UserDepartmentAccess`, `Inspector`, `Client`, `Department`, `Job`, `Assignment`, `ActivityLog`, `InspectorCert`, `JobType`, `PriceChart`, `LeaveRequest`, `Timesheet`, `InspectorCostHistory`, `JobStatusHistory`.

**Added for commercial (CM-046 / CM-056)**

| Model / fields | Purpose |
|----------------|---------|
| `UserRole.Finance` | Finance login |
| `Job.invoiceState`, `invoiceNo`, `invoiceNotes`, `invoiceUpdatedAt` | Tracker status |
| `InvoiceState` enum | NotInvoiced → Paid / OnHold / Rejected / Disputed… |
| `InvoiceTrackerImport` | Upload audit |
| `TimesheetPlaceholder` | `{{key}}` registry |
| `TimesheetDocTemplate` | Namable DOCX on disk |
| `Location` | Job location pick-list (CM-059; migration `20261223120000_locations`) |
| `Location.latitude`, `longitude` | Optional pin per place (CM-068; migration `20261224090000_location_coords`) |
| `Notification` | Bell items; release notes use link `#whats-new` (CM-069) |

- Money fields often `*Usd` in schema; UI displays **QAR**  
- Assignment stores cost snapshot at assign  
- Geo: `Job.latitude/longitude` = optional exact site; `Location` pin = place; `Client` coords = **office only**  

Schema: `server/prisma/schema.prisma`

---

## Recent changes (summary)

| ID | Status | Summary |
|----|--------|---------|
| CM-045 | In progress | Assign Outlook mailto (SMTP later) |
| CM-046 | Implemented | Finance role + invoice tracker + dept Invoicing |
| CM-047–050 | Implemented | Applus theme, dark mode, inspectors tabs, polish |
| CM-051 | Rejected | In-app timesheet-ref invoicing hub |
| CM-053 | Implemented | Auto logs from Est. hours |
| CM-054 | Implemented | Productive default 100% |
| CM-055 | Not implemented | Report Making job type |
| CM-056 | Implemented | DOCX timesheet templates + job print/mailto |
| CM-059–063 | Implemented | Location pick-list, day counts, inspector search, cancelled jobs in reports, planner quick schedule |
| CM-066 | Implemented | Job type rate is the billable rate; team-total Price (supersedes CM-052) |
| CM-067 | Implemented | Allocated hours split across the team |
| CM-068 | Implemented | Map pins at job location; optional site coordinates; client = office |
| CM-069 | Implemented | What's new banner + bell notification + email bulletin |

Full register: [`CHANGE-MANAGER.md`](./CHANGE-MANAGER.md) · effort: [`CHANGE-MANAGER-EFFORT.md`](./CHANGE-MANAGER-EFFORT.md).

---

## Related docs

| Doc | Audience |
|-----|----------|
| `USER GUIDE/Inspection-Hub-User-Guide.md` | Coordinators, managers, admins |
| `TIMESHEET-INVOICING-PLAN.md` | CM-045/046/056 commercial flow |
| Stakeholder guide (docs folder) | Broader UAT (may lag) |
| `AUTH.md` | Auth / Entra readiness |
| `PORTS.md` | Ports & isolation |
| `DOCKER-LIVE.md` | Live Docker |
| `CHANGE-MANAGER.md` | Change history |

---

*UAT / live Docker — SQLite. Not production-hardened for multi-tenant public cloud.*
