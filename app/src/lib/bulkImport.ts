import {
  cell,
  detectDayFirst,
  hasColumn,
  headerKey,
  parseAmount,
  parseYesNo,
  toIsoDate,
  type CsvTable,
} from './csv';

export type ImportPlan<T> = { items: T[]; problems: string[] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireColumns(table: CsvTable, columns: [string, ...string[]][]) {
  const missing = columns.filter((names) => !hasColumn(table, ...names)).map((names) => names[0]);
  return missing.length
    ? [`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Download the template to see the expected headers.`]
    : [];
}

// ---------- Employees ----------

export const EMPLOYEE_TEMPLATE: string[][] = [
  [
    'Employee_No',
    'Full_Name',
    'Department_Code',
    'Email',
    'Job_Title',
    'Status',
    'QE_Approved',
    'Highest_Qualification',
    'Base_Location',
    'Hire_Date',
    'Cert_Code',
    'Cert_Name',
    'Cert_Issuer',
    'Cert_Issued_On',
    'Cert_Expires_On',
  ],
  [
    'E9001',
    'Jane Rope',
    'ROPE',
    'jane.rope@applus.com',
    'Rope Access Technician',
    'Active',
    'No',
    'Diploma',
    'Doha',
    '2024-01-15',
    'IRATA-L2',
    'Level 2 Rope Access Technician',
    'IRATA',
    '2025-08-01',
    '2028-07-31',
  ],
  ['E9001', 'Jane Rope', 'ROPE', '', '', '', '', '', '', '', 'RRO', 'Rope Rescue Operator', 'IRATA', '2025-09-10', '2028-09-09'],
];

const EMP = {
  no: ['Employee_No', 'EmployeeNo', 'Emp_No', 'Staff_No', 'Employee_Number'],
  name: ['Full_Name', 'Name', 'Employee_Name'],
  dept: ['Department_Code', 'Department', 'Dept', 'Dept_Code'],
  email: ['Email', 'Email_Address'],
  title: ['Job_Title', 'Title', 'Designation'],
  status: ['Status'],
  qe: ['QE_Approved', 'QE'],
  qual: ['Highest_Qualification', 'Qualification'],
  base: ['Base_Location', 'Location'],
  hire: ['Hire_Date', 'Joining_Date', 'Date_Of_Joining', 'DOJ'],
  certCode: ['Cert_Code', 'Certification_Code'],
  certName: ['Cert_Name', 'Certification_Name'],
  certIssuer: ['Cert_Issuer', 'Issuer'],
  certIssued: ['Cert_Issued_On', 'Issued_On', 'Issue_Date'],
  certExpires: ['Cert_Expires_On', 'Expires_On', 'Expiry_Date'],
} satisfies Record<string, [string, ...string[]]>;

const STATUS: Record<string, 'Active' | 'OnLeave' | 'Training' | 'Inactive'> = {
  active: 'Active',
  onleave: 'OnLeave',
  leave: 'OnLeave',
  training: 'Training',
  inactive: 'Inactive',
};

export type EmployeeImportRow = {
  employeeNo: string;
  name: string;
  departmentCode: string;
  email: string | null;
  jobTitle: string | null;
  status: 'Active' | 'OnLeave' | 'Training' | 'Inactive';
  qeApproved: boolean;
  highestQualification: string | null;
  baseLocation: string | null;
  hireDate: string | null;
  certs: { code: string; name: string | null; issuer: string | null; issuedOn: string; expiresOn: string }[];
};

/** One employee per Employee_No; extra rows for the same employee add certificates. */
export function planEmployeeImport(table: CsvTable): ImportPlan<EmployeeImportRow> {
  const problems = requireColumns(table, [EMP.no, EMP.name, EMP.dept]);
  if (problems.length) return { items: [], problems };
  const dateCols = [...EMP.hire, ...EMP.certIssued, ...EMP.certExpires].map(headerKey);
  const dayFirst = detectDayFirst(
    table.records.flatMap((r) => dateCols.map((k) => r.values.get(k) ?? '')).filter(Boolean)
  );
  const byNo = new Map<string, EmployeeImportRow>();
  const bad = new Set<string>();

  for (const r of table.records) {
    const at = `Row ${r.line}`;
    const no = cell(r, ...EMP.no);
    const key = no.toUpperCase();
    if (!no) {
      problems.push(`${at}: Employee_No is blank — row skipped`);
      continue;
    }
    if (bad.has(key)) continue;
    let emp = byNo.get(key);
    if (!emp) {
      const name = cell(r, ...EMP.name);
      const dept = cell(r, ...EMP.dept);
      const email = cell(r, ...EMP.email);
      const hireRaw = cell(r, ...EMP.hire);
      const hire = toIsoDate(hireRaw, dayFirst);
      const statusRaw = cell(r, ...EMP.status);
      const status = statusRaw ? STATUS[headerKey(statusRaw)] : 'Active';
      const issues = [
        !name && 'Full_Name is blank',
        !dept && 'Department_Code is blank',
        email && !EMAIL_RE.test(email) && `Email "${email}" is not valid`,
        hire === null && `Hire_Date "${hireRaw}" is not a date`,
        !status && `Status "${statusRaw}" must be Active, On leave, Training or Inactive`,
      ].filter(Boolean);
      if (issues.length) {
        problems.push(`${at} (${no}): ${issues.join('; ')} — employee skipped`);
        bad.add(key);
        continue;
      }
      emp = {
        employeeNo: no,
        name,
        departmentCode: dept,
        email: email || null,
        jobTitle: cell(r, ...EMP.title) || null,
        status: status!,
        qeApproved: parseYesNo(cell(r, ...EMP.qe), false),
        highestQualification: cell(r, ...EMP.qual) || null,
        baseLocation: cell(r, ...EMP.base) || null,
        hireDate: hire || null,
        certs: [],
      };
      byNo.set(key, emp);
    }

    const certCode = cell(r, ...EMP.certCode);
    if (!certCode) continue;
    const issuedRaw = cell(r, ...EMP.certIssued);
    const expiresRaw = cell(r, ...EMP.certExpires);
    const issuedOn = toIsoDate(issuedRaw, dayFirst);
    const expiresOn = toIsoDate(expiresRaw, dayFirst);
    if (!issuedOn || !expiresOn) {
      problems.push(
        `${at} (${no}): certificate ${certCode} needs valid Cert_Issued_On and Cert_Expires_On dates — certificate skipped`
      );
      continue;
    }
    emp.certs.push({
      code: certCode,
      name: cell(r, ...EMP.certName) || null,
      issuer: cell(r, ...EMP.certIssuer) || null,
      issuedOn,
      expiresOn,
    });
  }
  return { items: [...byNo.values()], problems };
}

// ---------- Job types ----------

export const JOB_TYPE_TEMPLATE: string[][] = [
  [
    'Department_Code',
    'Job_Type_Code',
    'Job_Type_Name',
    'Description',
    'Day_Rate_QAR',
    'Hour_Rate_QAR',
    'Default_Hours',
    'Active',
    'Required_Cert_Code',
    'Required_Cert_Name',
    'Mandatory',
  ],
  ['ROPE', 'ANC-INSP', 'Anchor Inspection', 'Fall protection anchor inspection', '2200', '', '8', 'Yes', 'ANC-INSP', 'Fall Protection Anchor Inspection', 'Yes'],
  ['ROPE', 'ANC-INSP', 'Anchor Inspection', '', '', '', '', '', 'IRATA-L2', 'Level 2 Rope Access Technician', 'No'],
];

const JT = {
  dept: ['Department_Code', 'Department', 'Dept'],
  code: ['Job_Type_Code', 'Code', 'Type_Code'],
  name: ['Job_Type_Name', 'Name', 'Type_Name'],
  desc: ['Description'],
  day: ['Day_Rate_QAR', 'Day_Rate', 'DayRate', 'Default_Price_QAR', 'Price_QAR', 'Rate'],
  hour: ['Hour_Rate_QAR', 'Hour_Rate', 'HourRate', 'Hourly_Rate'],
  hours: ['Default_Hours', 'Hours_Per_Day'],
  active: ['Active'],
  certCode: ['Required_Cert_Code', 'Required_Cert_Codes', 'RequiredCertCodes', 'Cert_Code'],
  certName: ['Required_Cert_Name', 'Cert_Name'],
  mandatory: ['Mandatory'],
} satisfies Record<string, [string, ...string[]]>;

export type JobTypeImportRow = {
  code: string;
  name: string;
  description: string | null;
  dayRateUsd: number | null;
  hourRateUsd: number | null;
  defaultHours: number | null;
  active: boolean;
  requiredCerts: { code: string; name: string | null; mandatory: boolean }[];
};

/** One job type per code; extra rows for the same code add required certificates. */
export function planJobTypeImport(
  table: CsvTable,
  department: { code: string; name: string }
): ImportPlan<JobTypeImportRow> {
  const problems = requireColumns(table, [JT.code, JT.name]);
  if (problems.length) return { items: [], problems };
  const deptKeys = new Set([headerKey(department.code), headerKey(department.name)]);
  const byCode = new Map<string, JobTypeImportRow>();
  const bad = new Set<string>();

  for (const r of table.records) {
    const at = `Row ${r.line}`;
    const code = cell(r, ...JT.code);
    const key = code.toUpperCase();
    if (!code) {
      problems.push(`${at}: Job_Type_Code is blank — row skipped`);
      continue;
    }
    const dept = cell(r, ...JT.dept);
    if (dept && !deptKeys.has(headerKey(dept))) {
      problems.push(`${at} (${code}): department "${dept}" is not ${department.name} — upload it from that department's Job types page`);
      continue;
    }
    if (bad.has(key)) continue;
    let type = byCode.get(key);
    if (!type) {
      const name = cell(r, ...JT.name);
      const day = parseAmount(cell(r, ...JT.day));
      const hour = parseAmount(cell(r, ...JT.hour));
      const hours = parseAmount(cell(r, ...JT.hours));
      const issues = [
        !name && 'Job_Type_Name is blank',
        Number.isNaN(day) && 'Day rate is not a number',
        Number.isNaN(hour) && 'Hour rate is not a number',
        (Number.isNaN(hours) || (hours != null && (hours <= 0 || hours > 24))) && 'Default_Hours must be 1–24',
      ].filter(Boolean);
      if (issues.length) {
        problems.push(`${at} (${code}): ${issues.join('; ')} — job type skipped`);
        bad.add(key);
        continue;
      }
      type = {
        code,
        name,
        description: cell(r, ...JT.desc) || null,
        dayRateUsd: day,
        hourRateUsd: hour,
        defaultHours: hours,
        active: parseYesNo(cell(r, ...JT.active), true),
        requiredCerts: [],
      };
      byCode.set(key, type);
    }
    const certCell = cell(r, ...JT.certCode);
    const codes = certCell.split(/[|;,]/).map((c) => c.trim()).filter(Boolean);
    const certName = codes.length === 1 ? cell(r, ...JT.certName) || null : null;
    const mandatory = parseYesNo(cell(r, ...JT.mandatory), true);
    for (const c of codes) {
      if (!type.requiredCerts.some((x) => headerKey(x.code) === headerKey(c))) {
        type.requiredCerts.push({ code: c, name: certName, mandatory });
      }
    }
  }
  return { items: [...byCode.values()], problems };
}

// ---------- Users ----------

export const USER_TEMPLATE: string[][] = [
  ['Email', 'Full_Name', 'Role', 'Department_Codes'],
  ['jane.doe@applus.com', 'Jane Doe', 'Coordinator', 'LIFT|RIGS'],
  ['finance.user@applus.com', 'Finance User', 'Finance', ''],
];

const USR = {
  email: ['Email', 'Email_Address'],
  name: ['Full_Name', 'FullName', 'Name'],
  role: ['Role'],
  depts: ['Department_Codes', 'Departments', 'Department_Code', 'Department'],
} satisfies Record<string, [string, ...string[]]>;

export type UserImportRow = { email: string; fullName: string; role: string; departmentCodes?: string[] };

export function planUserImport(table: CsvTable, roles: readonly string[]): ImportPlan<UserImportRow> {
  const problems = requireColumns(table, [USR.email]);
  if (problems.length) return { items: [], problems };
  const items: UserImportRow[] = [];
  for (const r of table.records) {
    const at = `Row ${r.line}`;
    const email = cell(r, ...USR.email);
    const roleRaw = cell(r, ...USR.role) || 'Coordinator';
    const role = roles.find((x) => x.toLowerCase() === roleRaw.toLowerCase());
    if (!EMAIL_RE.test(email)) {
      problems.push(`${at}: Email "${email}" is not valid — row skipped`);
      continue;
    }
    if (!role) {
      problems.push(`${at} (${email}): Role "${roleRaw}" must be one of ${roles.join(', ')} — row skipped`);
      continue;
    }
    const depts = cell(r, ...USR.depts)
      .split(/[|;,]/)
      .map((c) => c.trim())
      .filter(Boolean);
    items.push({
      email,
      fullName: cell(r, ...USR.name) || email.split('@')[0],
      role,
      departmentCodes: depts.length ? depts : undefined,
    });
  }
  return { items, problems };
}
