# Inspection Hub — User Guide

**Updated:** 2026-12-02  
**For:** Coordinators, Managers, and Admins  
**What this is:** Plan inspection jobs, assign people, track capacity and certifications — by department.

---

## Start here

1. Open the app (usually `http://localhost:5180` or your live URL).
2. Sign in with your **email** and **password**.
3. On the home screen, **click a department card** (e.g. Lifting, NDT, Rigs).  
   That opens that department’s workspace in the left menu.
4. Use the menu for day-to-day work (Jobs, Planner, Inspectors, …).
5. When finished, **Sign out** at the bottom of the left menu.

**Tip:** Use **Light / Dark** at the bottom of the left menu if you prefer a darker screen.

| Your role | You can… |
|-----------|----------|
| **Coordinator** | Run jobs, assign people, job types, inspectors, leave, competency, reports; schedule from the Planner |
| **Manager** | Same as Coordinator, plus leave approval / oversight |
| **Admin** | Everything above + **Settings** (users & departments) + employee **CTC / cost** |

> Field inspectors do **not** sign in. Staff manage the roster. Commercial timesheets are handled **outside** the app (inspector → coordinator → finance).

---

## Where things live

### After you pick a department

| Menu item | Use it to… |
|-----------|------------|
| **Dashboard** | See this department’s load, pipeline, recent activity |
| **Jobs** | Create / assign / complete work; map under the board |
| **Inspectors** | View and manage employees (tabs switch department workspace) |
| **Job types** | Rates, hours, and required certs for this department |
| **Planner** | Who is free, booked, or on leave |
| **Competency** | Who holds which certifications |
| **Leave** | Record or approve leave |
| **Reports** | Activity, performance, overdue (**Cost & margin** = Admin only) |

Also on the left:

- **Clients** — shared client list. A client's coordinates are its **office** only; jobs are mapped at their own location.  
- **Settings** — Admin: everything. Coordinator / Manager: timesheet templates + job locations. Finance: invoice tracker + job locations.  
- **Bell** — notifications, including **What's new** after each update  

### What's new

After an update, a **What's new** banner appears at the top of the page, and a matching notification is added to the bell. Click **Show details** to see what changed for your role, or **Got it** to hide the banner. Clicking the bell notification opens the details again.

**← All departments** returns you to the home cards.

---

## Typical day (quick map)

| I want to… | Go to… |
|------------|--------|
| See today’s capacity | Department **Dashboard** or **Planner** |
| Raise a new job | **Jobs** → **+ New job** |
| Assign an inspector | Open the job → Assign (or assign while creating) |
| Email the assigned inspector | Envelope icon on the job card / job detail (opens Outlook — click Send) |
| Change commercial **Price** | Job detail → **Edit job** → **Price** (QAR) |
| Check certifications | **Competency** or inspector profile |
| Add many employees | **Inspectors** → **Bulk upload** |
| Add many job types | **Job types** → **Bulk upload** |
| Add a department / user | **Settings** (Admin) |
| Optional timesheet PDF helper | **Jobs** page → bottom section |

---

## Jobs — main workflow

On **Jobs**, the page order is:

1. Filters — **All / New / Active / Completed / Cancelled**  
2. **Board** or **List**  
3. **Map** (under the board)  
4. Optional **timesheet** helper at the bottom (not the commercial invoice process)

### Create a job

1. Department → **Jobs** → **+ New job**.  
2. Choose **Completion** (auto on end date vs manual), **Single / Team**, **Day rate / Hourly**.  
3. Pick a **Job type** — rates and estimated hours fill in for you:
   - Est. hours ≈ **default hours × calendar days × inspectors** (you can edit).  
   - Day jobs use **day rate**; hourly jobs use **hour rate**.  
4. Fill client, dates, location, priority.  
   - **Location** — pick from the list (type to filter) or type your own; **+ Add “…” to the list** saves a new place for everyone.  
   - **Site coordinates (optional)** — only for an exact spot within the location. Paste `latitude, longitude` (e.g. `24.9917, 51.5492`) or a Google Maps link; it is converted when you leave the field. Leave it blank to use the location’s pin.  
   - Under **Job end**, a hint shows the number of days (start and end included). Board cards show it too, e.g. `2026-12-01 — 2026-12-03 · 3d`.  
5. **Assign later** (job stays Proposed) or **Assign now** (fill inspector rows → job becomes Active). In each **Inspector** field, type to search by name or employee number; **This department** inspectors are listed first, then **Other departments**.  
6. Save.

### On the job

- **Edit** — title, dates, hours, location, site coordinates, scope, **Price (QAR)** (while Draft / Proposed / Active).  
- **Assign / reassign** — rates prefill from the job type.  
- **Email team** — after assign, click the **envelope** icon on the job card or job detail. Your **default mail app** opens with **all** assignees in **To** (job details + a short **Outlook calendar** link) — you only click **Send**. Inspectors without an email on file are skipped (tooltip says who).  
  To use **Classic Outlook**, set it as Windows’ default app for **mailto** / Email (Settings → Apps → Default apps). The “new” Outlook app often takes over otherwise.  
- **Activity logs** — created automatically for the assignment window; you can still edit.  
- **Mark complete** — confirm **Price**. Employee CTC is **not** shown here (Admin only, elsewhere).  
- Assign → job is **Active** (no “accept” step for the inspector).  
- Complete → job is **Closed**.  
- **Cancel job** — needs a reason. The job moves to the **Cancelled** column (reason shown in red, no Assign button) and does not count in utilization.

### Map

- Each dot is a **job at its own site**, so one client with several sites shows several dots.  
- **Blue** = New · **Green** = Active · **Gray** = Completed.  
- Where the pin comes from: the job’s **site coordinates** if set, otherwise the pin of its **Location** (Settings → Job locations).  
- A **hollow** dot is approximate: the job has no location pin, so it is shown at the client office. Add a location or coordinates to fix it. The footer shows how many jobs have no pin at all.  
- Tick **Show client offices** to add client offices as grey dashed rings.  
- Same filters as the board. Pop-out available for a larger view.

---

## Job types

Department → **Job types**.

- Set **Day rate**, **Hour rate**, and **Default hours** (any two calculate the third).  
- Attach required qualifications.  
- **+ New job type**, or **Bulk upload** (see [Bulk upload from a CSV file](#bulk-upload-from-a-csv-file)).  
  Template columns: `Department_Code, Job_Type_Code, Job_Type_Name, Description, Day_Rate_QAR, Hour_Rate_QAR, Default_Hours, Active, Required_Cert_Code, Required_Cert_Name, Mandatory`.  
  - Imports into the department you are in; rows for another department are skipped.  
  - Several certificates: repeat the job type on another row with the next certificate.  
  - Existing job types are updated by code. Blank rate or certificate cells keep what is already set.

---

## Inspectors (employees)

Department → **Inspectors**.

- Department **tabs** switch the workspace (one click moves you into that department).  
- Search; filter by status and QE.  
- **+ New employee**, or **Bulk upload** (see [Bulk upload from a CSV file](#bulk-upload-from-a-csv-file)).  
  Template columns: `Employee_No, Full_Name, Department_Code, Email, Job_Title, Status, QE_Approved, Highest_Qualification, Base_Location, Hire_Date, Cert_Code, Cert_Name, Cert_Issuer, Cert_Issued_On, Cert_Expires_On`.  
  - Department: code or name (e.g. `ROPE` or `Rope Access`); it must already exist in Settings.  
  - Several certificates: repeat the employee on another row with the next certificate.  
  - Existing employees are updated by Employee_No.

### Bulk upload from a CSV file

Used for employees, job types and users (Settings → Users → Bulk import).

1. Click **Bulk upload**, then **Download the CSV template**.  
2. Fill it in Excel, keeping the header row. Save with **File → Save As → CSV UTF-8 (Comma delimited)**.  
3. Click **Choose CSV file…** and pick the file. The app checks it first and shows how many rows are ready, plus any rows that need attention (e.g. a bad email or date), which are not imported.  
4. Click **Import**. The result shows what was created or updated.

Dates: `YYYY-MM-DD` is safest; Excel dates such as `9/5/2021` are also read. New certificate codes are added to the qualification catalog; codes are matched loosely, so `IRATA_L3` and `IRATA-L3` are the same.

### On an inspector’s profile

- **Edit details** — name, email, job title, department, base location, hire date, highest qualification (employee number cannot be changed). The email is shown under the name on the profile and in the Inspectors list.  
- Toggle **QE approved**.  
- Set status (Active / On leave / Training / Inactive).  
- **Mark inactive** — keeps history, leaves the assignable pool.  
- **Delete** — only if there is no job history; blocked while they have **open** assignments.  
- Manage certifications.  
- Billable rates are set on the **job type**, not on the inspector.  
- **CTC / daily cost** — **Admin only**.

---

## Competency, Planner, Leave

- **Competency** — click a matrix cell to add or update cert dates.  
- **Planner** — booking bars; half-day work shows as a **half-width** bar. Click an inspector’s day (or drag across days) to **Quick schedule**: add them to an open job or create a short job for those dates. You are warned about double bookings and leave.  
- **Leave** — keep leave accurate so Planner and capacity stay trustworthy.

---

## Settings

| Section | Who can use it |
|---------|----------------|
| Departments, Users & access | Admin |
| Timesheet templates | Coordinator, Manager, Admin |
| Invoice tracker upload | Finance, Admin |
| Job locations (add, edit name and pin, hide, delete) | Everyone with Settings |

### Departments

- Add (name + code, e.g. Rope Access / `ROPE`).  
- Edit name, code, manager email.  
- Delete only when there are **no open jobs** (people / closed jobs move to Unassigned/HOLD).

### Users

- Add or edit **Admin**, **Manager**, **Coordinator**.  
- Give department access (or leave blank for all departments).  
- Bulk import from a CSV file (template: `Email, Full_Name, Role, Department_Codes`); temporary passwords are shown once for export.

### Job locations

- The list behind the **Location** field on jobs.  
- **Add location**, **Edit**, **Hide** (stays on old jobs, leaves the pick-list) or **Delete**.  
- Each place can have an optional **pin** (`latitude, longitude` or a Google Maps link). Jobs at that location are mapped there. Each row shows `pin …` or `no pin`.

---

## Reports

- Activity, performance, overdue — for the active department.  
- **Cancelled jobs** — a scorecard tile and a card listing each cancelled job with dates, who cancelled and the reason.  
- **Cost & margin** — Admin only (job **Price** vs cost).

---

## Rules to remember

- Always **pick a department** first — work is scoped to that workspace.  
- On-screen money is **QAR**.  
- **Price** = commercial job price. **Billable rate** = set on the job type; job Price is the team total. **CTC** = employee cost (Admin only).  
- Assign → **Active**. Complete → **Closed**.  
- Inspectors have **no login**.  
- Theme preference (Light/Dark) is saved in your browser.

---

## Coming soon (planned — not in the app yet)

These are agreed but **not built** yet:

1. **Automatic email on assign** (SMTP) — today you use the **envelope** icon to open Outlook; full auto-send may come later.  
2. **Finance role** — uploads a company **invoice tracker** under **Settings**.  
3. **Invoicing per department** — each dept shows job invoice status from that upload; jobs missing from the file show as **Not invoiced**.

Commercial timesheets stay **offline** (inspector → coordinator → finance) until then.

---

## Live / UAT update (IT)

```powershell
cd C:\Apps\inspection-hub
git pull
docker compose up -d --build
```

Optional NDT roster reload:

```powershell
docker compose exec api npm run db:import-ndt
```

---

*Keep only this file in `docs/USER GUIDE/` so staff always open the latest guide.*
