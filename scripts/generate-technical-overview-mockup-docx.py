"""Generate Inspection Hub technical overview (mockup version) Word doc."""
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor

OUT = r"D:\CURSOR\Inspector Hub\docs\Inspection-Hub-Technical-Overview-Mockup.docx"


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


def bullets(doc, items):
    for line in items:
        doc.add_paragraph(line, style="List Bullet")


def main():
    doc = Document()
    title = doc.add_heading("Inspection Hub — Technical Overview", 0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    stage = doc.add_paragraph()
    stage.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = stage.add_run("MOCKUP VERSION — Requirements-alignment pilot")
    run.bold = True
    run.font.size = Pt(14)
    run.font.color.rgb = RGBColor(0xC0, 0x50, 0x00)
    sub = doc.add_paragraph("Product name: Inspection Hub (Applus Velosi) · Document date: 2026-12-23")
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    doc.add_paragraph("")

    notice = doc.add_paragraph()
    r = notice.add_run("Status notice. ")
    r.bold = True
    notice.add_run(
        "Inspection Hub is currently running as a mockup version. Its purpose is to let a small group "
        "of users try the screens and workflows so the business requirements can be confirmed before a "
        "production build is approved. Access is limited to a couple of nominated users in each "
        "department. Data entered during the pilot is test data and is not the system of record for "
        "operations, payroll, or invoicing."
    )

    doc.add_heading("1. Purpose of the mockup", level=1)
    add_table(
        doc,
        ["Goal", "What it means"],
        [
            ["Align requirements", "Users try real-looking screens and flows, then confirm, correct, or reject each requirement"],
            ["Reduce rework", "Gaps are found while changes are cheap, before production investment"],
            ["Validate workflow fit", "Check job → assign → track → timesheet → invoice-status against how each department works"],
            ["Capture change requests", "Feedback is logged as numbered change items (CM-xxx) and prioritised"],
            ["Inform production scope", "Agreed features become the production baseline; rejected items are dropped"],
        ],
    )
    doc.add_paragraph("What the mockup is not:")
    bullets(
        doc,
        [
            "Not a live operational system; existing processes and spreadsheets remain the official record",
            "Not connected to ERP, payroll, HRIS, or email servers",
            "Not sized, hardened, or supported for company-wide production use",
        ],
    )

    doc.add_heading("2. Pilot access model", level=1)
    add_table(
        doc,
        ["Item", "Mockup setting"],
        [
            ["Who has access", "A couple of nominated users per department (typically a Coordinator and/or Manager)"],
            ["Admin", "Product owner / IT for user setup and resets"],
            ["Finance", "One nominated Finance user to test the invoice tracker flow"],
            ["Field inspectors", "No login (roster managed by staff, as in the target design)"],
            ["Account type", "Local email + password issued by Admin; reset from Settings"],
            ["Department scope", "Each pilot user sees only their assigned department(s)"],
        ],
    )
    mono(
        doc,
        """Lifting                  (2 pilot users) ─┐
Rigs                     (2 pilot users) ─┤
NDT                      (2 pilot users) ─┼──► Inspection Hub mockup
Mechanical / Electrical  (2 pilot users each) ─┤
Finance                  (1 pilot user)  ─┘
Admin / product owner ── users, resets, config ──► mockup""",
    )

    doc.add_heading("3. Requirements-alignment loop", level=1)
    mono(
        doc,
        """Pilot user tries a workflow
    → Feedback: works / missing / wrong
    → Logged as change request CM-xxx
    → Product owner review
        ├─ Agreed   → mockup updated → user re-tests
        │               ├─ confirmed → added to production baseline
        │               └─ not yet   → back to feedback
        └─ Rejected / deferred → recorded with reason""",
    )
    doc.add_paragraph(
        "All decisions are recorded in CHANGE-MANAGER.md, including implemented, rejected, and "
        "not-yet-built items. That register is the traceable link between pilot feedback and the "
        "production scope."
    )

    doc.add_heading("4. What pilot users can try", level=1)
    bullets(
        doc,
        [
            "Plan and track inspection jobs (board, list, map)",
            "Assign inspectors with cert / QE rules; Outlook mailto on assign",
            "Planner (click / drag a day to quick schedule), leave, competency, reports incl. cancelled jobs",
            "Location pick-list, day counts on dates, type-to-search inspector picker",
            "Activity logs (auto from schedule using Est. hours; productive default 100%)",
            "DOCX timesheet fill/print/mailto from job data (placeholders)",
            "Finance invoice tracker upload + per-department invoicing status",
        ],
    )
    doc.add_heading("End-to-end flow being validated", level=2)
    mono(
        doc,
        """Create job
    → Assign inspector(s) + Outlook mailto (job ref)
    → Job Active + auto activity logs (Est. hours; productive 100%)
    → Complete / auto-complete on end date → Closed
    → Print DOCX timesheet (placeholders) + mailto
    → Finance uploads invoice CSV → per-dept Invoicing status""",
    )
    doc.add_heading("Job lifecycle", level=2)
    mono(
        doc,
        """[*] → Draft (create)
 Draft → Active (assign)
 Active → Closed (manual complete OR auto-complete on end date)
 Draft/Active → Cancelled""",
    )

    doc.add_heading("5. Feature status in the mockup", level=1)
    add_table(
        doc,
        ["Area", "Mockup status", "Notes for reviewers"],
        [
            ["Department workspaces", "Working", "Confirm menu, naming, and department split"],
            ["Jobs board / list / map", "Working", "Confirm fields, statuses, and filters"],
            ["Assign + certs / QE rules", "Working", "Confirm eligibility rules per department"],
            ["Assign email", "Mailto only", "Automatic email (SMTP) not connected in mockup"],
            ["Planner / leave / competency", "Working", "Confirm capacity rules"],
            ["Planner quick schedule", "Working", "Click / drag an inspector's days to add them to a job or create a short job"],
            ["Location pick-list, day counts, inspector search", "Working", "Confirm seed locations with TPI"],
            ["Cancelled jobs (board + Reports)", "Working", "Excluded from utilization"],
            ["Monthly / unit-rate billing", "Not built", "Deferred (CM-057, CM-064)"],
            ["Activity logs", "Working", "Auto hours from Est. hours; productive 100% by default"],
            ["Timesheet templates (DOCX)", "Working", "Upload a real template to confirm placeholder fit"],
            ["PDF templates", "Not in mockup", "Deferred"],
            ["Finance invoice tracker", "Working (CSV)", "Confirm column names and status values with Accounts"],
            ["Daily invoice digest email", "Not in mockup", "Needs SMTP"],
            ["Report Making job type", "Not built", "Logged as CM-055, pending confirmation"],
            ["Single sign-on (Entra ID)", "Not in mockup", "Schema ready; local logins used for pilot"],
        ],
    )

    doc.add_heading("6. Mockup environment (technical)", level=1)
    add_table(
        doc,
        ["Layer", "Mockup choice", "Production consideration"],
        [
            ["Frontend", "React 19, Vite, TypeScript, Tailwind", "Retain"],
            ["Backend", "Express 5, TypeScript", "Retain or re-host per IT standard"],
            ["Database", "SQLite (single file)", "Move to managed SQL (e.g. SQL Server / PostgreSQL)"],
            ["Files", "Local documents/ folder", "Network share or managed storage with backup"],
            ["Auth", "Local email/password, JWT cookie", "Microsoft Entra ID single sign-on"],
            ["Email", "Outlook mailto (user clicks Send)", "SMTP / Graph automatic sending"],
            ["Hosting", "Single Docker host", "IT-managed hosting, monitoring, backup"],
            ["Users", "A couple per department", "All departments, role-based"],
        ],
    )
    mono(
        doc,
        """Pilot users (browser)
    → Inspection Hub web UI :5180
         │ auth cookie /api
         ▼
      API :4100
         ├─ SQLite (test data)
         └─ documents/ (templates, CSV imports)
Web UI -.-> Outlook mailto (assign + timesheet)""",
    )

    doc.add_heading("7. Roles available in the mockup", level=1)
    add_table(
        doc,
        ["Role", "Pilot use"],
        [
            ["Coordinator", "Create and assign jobs, log activity, print timesheets for their department"],
            ["Manager", "Same as Coordinator, plus leave approval"],
            ["Finance", "Upload invoice tracker; view invoicing status"],
            ["Admin", "Set up pilot users and departments; reset passwords"],
        ],
    )
    doc.add_paragraph(
        "Each user only sees the departments assigned to them. Employee cost (CTC) is visible to Admin only."
    )

    doc.add_heading("8. Data handling during the pilot", level=1)
    add_table(
        doc,
        ["Data type", "Pilot rule"],
        [
            ["Jobs, assignments, logs", "Test or sample entries; may be wiped between rounds"],
            ["Inspector roster", "Imported from current lists to make the mockup realistic"],
            ["Clients, rates, prices", "Indicative values for testing screens"],
            ["Personal / cost data", "Limited to the pilot group; CTC restricted to Admin"],
            ["Uploaded templates / CSVs", "Stored locally for testing only"],
        ],
    )
    doc.add_paragraph(
        "The mockup database is not backed up as an official record and may be reset at any time. "
        "Do not rely on it for real commercial or HR decisions."
    )

    doc.add_heading("9. Exit criteria: mockup → production", level=1)
    for i, line in enumerate(
        [
            "Each pilot department has signed off its core workflow (job → assign → complete → timesheet).",
            "Finance has confirmed the invoice tracker columns and status values using a real sample file.",
            "Open change requests are agreed, rejected, or deferred with a recorded decision.",
            "IT has agreed the production hosting, database, single sign-on, and email approach.",
            "Data migration rules for roster, clients, and job types are agreed.",
        ],
        start=1,
    ):
        doc.add_paragraph(f"{i}. {line}")
    mono(
        doc,
        "Mockup pilot → Requirements signed off → Production design + IT approval "
        "→ Production build → UAT with wider users → Go-live",
    )

    doc.add_heading("10. Change log reference", level=1)
    add_table(
        doc,
        ["ID", "Status", "Summary"],
        [
            ["CM-045", "In progress", "Assign Outlook mailto (SMTP later)"],
            ["CM-046", "Implemented in mockup", "Finance role + invoice tracker + dept invoicing"],
            ["CM-047–050", "Implemented in mockup", "Applus theme, dark mode, inspector tabs, polish"],
            ["CM-051", "Rejected", "In-app timesheet-ref invoicing hub"],
            ["CM-052", "Implemented in mockup", "Coordinator billable edit"],
            ["CM-053", "Implemented in mockup", "Auto logs from Est. hours"],
            ["CM-054", "Implemented in mockup", "Productive default 100%"],
            ["CM-055", "Not built", "Report Making job type"],
            ["CM-056", "Implemented in mockup", "DOCX timesheet templates + job print/mailto"],
            ["CM-057 / CM-064", "Deferred", "Monthly rate; unit rate billing (future requirements)"],
            ["CM-059–063", "Implemented in mockup", "Location list, day counts, inspector search, cancelled jobs in reports, planner quick schedule"],
            ["CM-066 / CM-067", "Implemented in mockup", "Job type = billable rate, team-total Price; allocated hours split"],
        ],
    )
    doc.add_paragraph("Full register: CHANGE-MANAGER.md")

    doc.add_paragraph("")
    foot = doc.add_paragraph(
        "Mockup version for requirements alignment. Limited pilot access. Not a production system."
    )
    foot.runs[0].italic = True

    doc.save(OUT)
    print("Wrote", OUT)


if __name__ == "__main__":
    main()
