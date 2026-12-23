"""Generate Inspection Hub technical overview Word doc."""
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt

OUT = r"D:\CURSOR\Inspector Hub\docs\Inspection-Hub-Technical-Overview.docx"


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1, cols=len(headers))
    table.style = "Table Grid"
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = h
        for p in hdr[i].paragraphs:
            for r in p.runs:
                r.bold = True
    for row in rows:
        cells = table.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = val
    doc.add_paragraph("")


def mono(doc, text):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.font.name = "Consolas"
    run.font.size = Pt(9)
    return p


def main():
    doc = Document()
    title = doc.add_heading("Inspection Hub — Technical Overview", 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    sub = doc.add_paragraph("Product name: Inspection Hub (Applus Velosi)")
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    note = doc.add_paragraph(
        "Technical datasheet for developers and IT. Last updated 2026-12-23 (through CM-067). "
        "End-user guide: docs/USER GUIDE/Inspection-Hub-User-Guide.md"
    )
    note.alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.add_paragraph("")

    doc.add_heading("What it is", level=1)
    doc.add_paragraph(
        "Department-centric web app for field inspection operations in Qatar: plan/assign jobs, "
        "certs/QE rules, planner, activity logs, DOCX timesheet print, and Finance invoice tracking. "
        "Field inspectors do not sign in (CM-033); staff manage the roster."
    )

    doc.add_heading("End-to-end flow", level=1)
    mono(
        doc,
        """Create job
    → Assign inspector(s) + Outlook mailto (job ref)
    → Job Active + auto activity logs (Est. hours; productive 100%)
    → Complete / auto-complete on end date → Closed
    → Print DOCX timesheet (placeholders) + mailto
    → Finance uploads invoice CSV → per-dept Invoicing status""",
    )

    doc.add_heading("Job lifecycle", level=1)
    mono(
        doc,
        """[*] → Draft (create)
 Draft → Active (assign)
 Active → Closed (manual complete OR auto-complete on end date)
 Draft/Active → Cancelled""",
    )
    doc.add_paragraph(
        "Assign makes job Active immediately (no accept step). Optional Requires QE-approved inspector. "
        "Auto logs: hours = estimatedHours / (jobDays × assignees); productive = hours. "
        "Pipeline UI: New · Active · Completed · Cancelled (reason shown, no assign, excluded from "
        "utilization and cost report; untouched auto logs removed on cancel). "
        "Price = team total of days × billable rate (job type); allocated hours split across members by days on site."
    )

    doc.add_heading("Timesheet + invoice flow", level=1)
    mono(
        doc,
        """Settings: placeholders + namable DOCX templates
Job detail: inspector + date range + single|per-day → fill DOCX → download / mailto
Finance: upload tracker CSV → Job.invoiceState; Closed not in file → NotInvoiced
(PDF templates deferred; daily invoice digest needs SMTP)""",
    )

    doc.add_heading("Stack", level=1)
    add_table(
        doc,
        ["Layer", "Technology"],
        [
            ["Frontend", "React 19, Vite, TypeScript, Tailwind, React Router, Leaflet"],
            ["Backend", "Express 5, TypeScript (tsx)"],
            ["Data", "Prisma + SQLite"],
            ["Files", "documents/ (templates, invoice imports); optional docs root env"],
            ["Auth", "JWT httpOnly cookie (isolated from sibling apps)"],
            ["DOCX fill", "jszip (replace {{placeholders}} only)"],
        ],
    )
    for line in [
        "app/ — SPA (proxies /api → API)",
        "server/ — REST API, Prisma, workflow, documents",
        "docs/ — guides and change register",
        "scripts/ — Word generators, etc.",
    ]:
        doc.add_paragraph(line, style="List Bullet")

    doc.add_heading("Architecture", level=1)
    mono(
        doc,
        """Browser :5180 → React SPA
         │ auth cookie
         ▼
      Express API :4100
         ├─ Prisma → SQLite
         ├─ documents/ templates + CSV imports
         └─ boot: promote / auto-close / auto-log refresh
SPA  -.-> Outlook mailto (assign + timesheet)""",
    )

    doc.add_heading("Ports & isolation", level=1)
    add_table(doc, ["Service", "Port"], [["Web UI", "5180"], ["API", "4100"]])
    doc.add_paragraph(
        "Auth cookie is isolated from sibling Applus apps. See docs/PORTS.md. "
        'Health: GET /api/health → { "status": "ok", ... }'
    )

    doc.add_heading("Roles & authorization", level=1)
    add_table(
        doc,
        ["Role", "Access"],
        [
            ["Coordinator", "Dept jobs, assign, planner (quick schedule), reports (non-cost), timesheet print"],
            ["Manager", "Same + leave approve"],
            ["Admin", "All + Settings + CTC/cost + Finance break-glass"],
            ["Finance", "Invoice tracker upload; invoicing views; templates — not job assign"],
            ["Inspector", "No staff login (CM-033)"],
        ],
    )
    doc.add_paragraph(
        "STAFF_ROLES = Coordinator/Manager/Admin (ops). STAFF_PLUS_FINANCE includes Finance. "
        "Department ACL via UserDepartmentAccess (empty = all depts)."
    )

    doc.add_heading("Department-centric IA", level=1)
    doc.add_paragraph(
        "Home department cards → /d/:deptCode workspace (Dashboard, Jobs, Inspectors, Job types, "
        "Planner, Competency, Leave, Reports, Invoicing). Shared: Clients, Settings. Light/Dark + Applus theme."
    )

    doc.add_heading("Main API groups", level=1)
    add_table(
        doc,
        ["Prefix", "Notes"],
        [
            ["/api/auth", "Login, logout, session"],
            ["/api/jobs", "CRUD, assign, complete, price, pipeline"],
            ["/api/activity-logs", "Create / batch / update"],
            ["/api/timesheet-docs", "Placeholders, DOCX templates, fill, mailto-preview (CM-056)"],
            ["/api/invoicing", "Invoice list, CSV upload, sample (CM-046)"],
            ["/api/timesheets", "Period helper PDF (ops helper)"],
            ["/api/reports", "Activity/performance/overdue; /costs Admin only"],
            ["/api/inspectors", "Profiles; costs (billable staff / CTC Admin)"],
            ["/api/planner", "Capacity / conflicts; bars follow assignment mob/demob dates (CM-063)"],
            ["/api/locations", "Job location pick-list: list, add, rename, hide, delete (CM-059)"],
            ["/api/map, …", "Map, leave, competency, dashboard, users"],
        ],
    )

    doc.add_heading("Data highlights", level=1)
    doc.add_paragraph(
        "Core: User, UserDepartmentAccess, Inspector, Client, Department, Job, Assignment, "
        "ActivityLog, InspectorCert, JobType, PriceChart, LeaveRequest, Timesheet, InspectorCostHistory."
    )
    doc.add_paragraph(
        "Commercial: UserRole.Finance; Job.invoiceState/No/Notes/UpdatedAt; InvoiceState enum; "
        "InvoiceTrackerImport; TimesheetPlaceholder; TimesheetDocTemplate; Location (CM-059 pick-list). "
        "Money fields often *Usd in schema; UI shows QAR."
    )

    doc.add_heading("Recent changes (summary)", level=1)
    add_table(
        doc,
        ["ID", "Status", "Summary"],
        [
            ["CM-045", "In progress", "Assign Outlook mailto (SMTP later)"],
            ["CM-046", "Implemented", "Finance role + invoice tracker + dept Invoicing"],
            ["CM-047–050", "Implemented", "Applus theme, dark mode, inspectors tabs, polish"],
            ["CM-051", "Rejected", "In-app timesheet-ref invoicing hub"],
            ["CM-052", "Implemented", "Coordinator billable edit"],
            ["CM-053", "Implemented", "Auto logs from Est. hours"],
            ["CM-054", "Implemented", "Productive default 100%"],
            ["CM-055", "Not implemented", "Report Making job type"],
            ["CM-056", "Implemented", "DOCX timesheet templates + job print/mailto"],
            ["CM-057", "Deferred", "Monthly rate basis (future requirement)"],
            ["CM-058", "Rejected", "TPI job types (TPI lead maintains own)"],
            ["CM-059", "Implemented", "Location pick-list + Settings > Job locations"],
            ["CM-060", "Implemented", "Number of days on forms, detail, cards"],
            ["CM-061", "Implemented", "Inspector search, own department first"],
            ["CM-062", "Implemented", "Cancelled jobs in Reports; out of utilization"],
            ["CM-063", "Implemented", "Planner quick schedule (click/drag a day)"],
            ["CM-064", "Deferred", "Unit rate billing (future requirement)"],
            ["CM-065", "Rejected", "Email envelope for TPI users (dropped)"],
            ["CM-066", "Implemented", "Job type rate = billable; team-total Price; report maths"],
            ["CM-067", "Implemented", "Allocated hours split across team"],
        ],
    )
    doc.add_paragraph("Full register: docs/CHANGE-MANAGER.md")

    doc.add_heading("Related docs", level=1)
    for line in [
        "USER GUIDE/Inspection-Hub-User-Guide.md — staff guide",
        "TIMESHEET-INVOICING-PLAN.md — commercial flow",
        "AUTH.md / PORTS.md / DOCKER-LIVE.md",
        "CHANGE-MANAGER.md / CHANGE-MANAGER-EFFORT.md",
    ]:
        doc.add_paragraph(line, style="List Bullet")

    doc.add_paragraph("")
    foot = doc.add_paragraph(
        "UAT / live Docker — SQLite. Not production-hardened for multi-tenant public cloud."
    )
    foot.runs[0].italic = True

    doc.save(OUT)
    print("Wrote", OUT)


if __name__ == "__main__":
    main()
