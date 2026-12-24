const API = import.meta.env.VITE_API_URL ?? '';
import type { JobTiming } from './jobProgress';
import type { JobCertSummary } from './certs';

let onUnauthorized: (() => void) | null = null;

export function setUnauthorizedHandler(handler: () => void) {
  onUnauthorized = handler;
}

export const API_OFFLINE_MESSAGE =
  'Cannot reach the IRPPMS API on port 4100. Start it with `npm run dev` from the project root, or run `npm run dev` in the `server` folder (keep it running in a separate terminal).';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...options,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });
  } catch {
    throw new Error(API_OFFLINE_MESSAGE);
  }

  if (!res.ok) {
    if (res.status === 401) {
      onUnauthorized?.();
    }
    const err = await res.json().catch(() => ({ error: res.statusText }));
    const message = err.error ?? res.statusText ?? 'Request failed';
    if (res.status >= 500 && /proxy|ECONNREFUSED|socket hang up/i.test(message)) {
      throw new Error(API_OFFLINE_MESSAGE);
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await fetch(`${API}/api/health`, { credentials: 'include' });
    return res.ok;
  } catch {
    return false;
  }
}

export const api = {
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request<{ user: User }>('/api/auth/me'),
  kpis: () =>
    request<{ openJobs: number; activeInspectors: number; activeJobs: number }>(
      '/api/dashboard/kpis'
    ),
  operationsDashboard: (params?: { departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<OperationsDashboardData>(`/api/dashboard/operations${qs ? `?${qs}` : ''}`);
  },
  departmentsOverview: () => request<DepartmentOverview[]>('/api/departments/overview'),
  competency: (params?: { departmentId?: number; departmentCode?: string }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    if (params?.departmentCode) q.set('departmentCode', params.departmentCode);
    const qs = q.toString();
    return request<CompetencyData>(`/api/competency${qs ? `?${qs}` : ''}`);
  },
  inspectorDashboard: () =>
    request<{
      counts: { activeJobs: number; completedJobs: number };
      activeJobs: Assignment[];
      recentCompleted: Assignment[];
    }>('/api/dashboard/inspector'),
  jobsBoard: () => request<JobsBoardResponse>('/api/jobs/pipeline'),
  pipeline: () => request<JobsBoardResponse>('/api/jobs/pipeline'),
  jobs: () => request<Job[]>('/api/jobs'),
  job: (id: number) => request<JobDetail>(`/api/jobs/${id}`),
  createJob: (data: CreateJobPayload) => request<JobDetail>('/api/jobs', { method: 'POST', body: JSON.stringify(data) }),
  submitJob: (id: number) => request(`/api/jobs/${id}/submit`, { method: 'POST' }),
  rerunJobAssessment: (id: number) => request(`/api/jobs/${id}/rerun-assessment`, { method: 'POST' }),
  assignJob: (
    id: number,
    inspectorId: number,
    opts?: {
      role?: string;
      agreedPriceUsd?: number | null;
      mobDate?: string;
      demobDate?: string;
      dayRateUsd?: number | null;
      allowOverfill?: boolean;
      allocatedHours?: number;
    }
  ) =>
    request(`/api/jobs/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify({
        inspectorId,
        role: opts?.role,
        agreedPriceUsd: opts?.agreedPriceUsd,
        mobDate: opts?.mobDate,
        demobDate: opts?.demobDate,
        dayRateUsd: opts?.dayRateUsd,
        allowOverfill: opts?.allowOverfill,
        allocatedHours: opts?.allocatedHours,
      }),
    }),
  removeJobAssignment: (jobId: number, assignmentId: number) =>
    request(`/api/jobs/${jobId}/assignments/${assignmentId}/remove`, { method: 'POST' }),
  assignCandidates: (id: number) =>
    request<{ items: AssignCandidate[] }>(`/api/jobs/${id}/assign-candidates`),
  cancelJob: (id: number, note: string) =>
    request<JobDetail>(`/api/jobs/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    }),
  jobDuplicates: (params: {
    clientId: number;
    departmentId: number;
    startDate: string;
    endDate: string;
    jobTypeId?: number;
    title?: string;
    excludeId?: number;
  }) => {
    const q = new URLSearchParams();
    q.set('clientId', String(params.clientId));
    q.set('departmentId', String(params.departmentId));
    q.set('startDate', params.startDate);
    q.set('endDate', params.endDate);
    if (params.jobTypeId) q.set('jobTypeId', String(params.jobTypeId));
    if (params.title) q.set('title', params.title);
    if (params.excludeId) q.set('excludeId', String(params.excludeId));
    return request<{ items: DuplicateJobHit[] }>(`/api/jobs/duplicates?${q}`);
  },
  completeJob: (
    id: number,
    inspectorId: number,
    comments: string,
    agreedPriceUsd?: number | null,
    members?: CompleteJobMemberPayload[]
  ) =>
    request<JobDetail>(`/api/jobs/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ inspectorId, comments, agreedPriceUsd, members }),
    }),
  updateJobPrice: (id: number, agreedPriceUsd: number) =>
    request<JobDetail>(`/api/jobs/${id}/price`, { method: 'PUT', body: JSON.stringify({ agreedPriceUsd }) }),
  jobTypes: (params?: { departmentId?: number; departmentCode?: string }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    if (params?.departmentCode) q.set('departmentCode', params.departmentCode);
    const qs = q.toString();
    return request<JobType[]>(`/api/job-types${qs ? `?${qs}` : ''}`);
  },
  jobTypesAll: (params?: { departmentId?: number; departmentCode?: string }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    if (params?.departmentCode) q.set('departmentCode', params.departmentCode);
    const qs = q.toString();
    return request<JobType[]>(`/api/job-types/all${qs ? `?${qs}` : ''}`);
  },
  createJobType: (data: JobTypePayload) =>
    request<JobType>('/api/job-types', { method: 'POST', body: JSON.stringify(data) }),
  updateJobType: (id: number, data: Partial<JobTypePayload> & { active?: boolean }) =>
    request<JobType>(`/api/job-types/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteJobType: (id: number) =>
    request<{ ok: boolean; id: number }>(`/api/job-types/${id}`, { method: 'DELETE' }),
  bulkImportJobTypes: (data: {
    departmentId: number;
    jobTypes: {
      code: string;
      name: string;
      description?: string | null;
      dayRateUsd?: number | null;
      hourRateUsd?: number | null;
      defaultHours?: number | null;
      active?: boolean;
      requiredCertCodes?: string | null;
      requiredCerts?: { code: string; name?: string | null; mandatory?: boolean }[];
    }[];
  }) =>
    request<{ created: string[]; updated: string[]; errors: { code: string; error: string }[] }>(
      '/api/job-types/bulk-import',
      { method: 'POST', body: JSON.stringify(data) }
    ),
  myAssignments: () =>
    request<{ pending: Assignment[]; pendingQe: Assignment[]; active: Assignment[]; completed: Assignment[] }>(
      '/api/assignments/mine'
    ),
  timesheets: () => request<Timesheet[]>('/api/timesheets'),
  timesheet: (id: number) => request<TimesheetDetail>(`/api/timesheets/${id}`),
  timesheetDefaults: () => request<{ periodStart: string; periodEnd: string }>('/api/timesheets/defaults'),
  previewTimesheet: (params: { inspectorId?: number; periodStart: string; periodEnd: string }) => {
    const q = new URLSearchParams();
    if (params.inspectorId) q.set('inspectorId', String(params.inspectorId));
    q.set('periodStart', params.periodStart);
    q.set('periodEnd', params.periodEnd);
    return request<TimesheetPreview>(`/api/timesheets/preview?${q}`);
  },
  generateTimesheet: (data: { inspectorId?: number; periodStart: string; periodEnd: string }) =>
    request<Timesheet>('/api/timesheets/generate', { method: 'POST', body: JSON.stringify(data) }),
  timesheetReportPdfUrl: (params: { inspectorId?: number; periodStart: string; periodEnd: string }) => {
    const q = new URLSearchParams();
    if (params.inspectorId) q.set('inspectorId', String(params.inspectorId));
    q.set('periodStart', params.periodStart);
    q.set('periodEnd', params.periodEnd);
    return `${API}/api/timesheets/report.pdf?${q}`;
  },
  timesheetPdfUrl: (id: number) => `${API}/api/timesheets/${id}/pdf`,

  // CM-046 invoicing
  invoiceJobs: (params?: { departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<InvoiceJobRow[]>(`/api/invoicing${qs ? `?${qs}` : ''}`);
  },
  invoiceImports: () => request<InvoiceImportRow[]>('/api/invoicing/imports'),
  invoiceSampleCsvUrl: () => `${API}/api/invoicing/sample.csv`,
  uploadInvoiceTracker: (data: { fileName: string; contentBase64: string }) =>
    request<{
      importId: number;
      matched: number;
      rowCount: number;
      unknownRefs: string[];
      closedMarkedNotInvoiced: number;
    }>('/api/invoicing/upload', { method: 'POST', body: JSON.stringify(data) }),

  // CM-056 timesheet templates
  timesheetPlaceholders: () => request<TimesheetPlaceholder[]>('/api/timesheet-docs/placeholders'),
  createTimesheetPlaceholder: (data: {
    key: string;
    label: string;
    description?: string | null;
    sampleValue?: string | null;
  }) =>
    request<TimesheetPlaceholder>('/api/timesheet-docs/placeholders', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteTimesheetPlaceholder: (id: number) =>
    request<{ ok: boolean }>(`/api/timesheet-docs/placeholders/${id}`, { method: 'DELETE' }),
  timesheetDocTemplates: () => request<TimesheetDocTemplate[]>('/api/timesheet-docs/templates'),
  timesheetSampleDocxUrl: () => `${API}/api/timesheet-docs/templates/sample.docx`,
  uploadTimesheetDocTemplate: (data: {
    name: string;
    description?: string | null;
    fileName: string;
    contentBase64: string;
  }) =>
    request<TimesheetDocTemplate>('/api/timesheet-docs/templates', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteTimesheetDocTemplate: (id: number) =>
    request<{ ok: boolean }>(`/api/timesheet-docs/templates/${id}`, { method: 'DELETE' }),
  fillTimesheetDoc: async (data: {
    jobId: number;
    inspectorId: number;
    templateId: number;
    fromDate?: string;
    toDate?: string;
    mode: 'single' | 'per_day';
  }) => {
    const res = await fetch(`${API}/api/timesheet-docs/fill`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: res.statusText }));
      throw new Error(err.error ?? 'Fill failed');
    }
    const ct = res.headers.get('content-type') ?? '';
    if (ct.includes('application/json')) {
      return (await res.json()) as {
        files: { fileName: string; mimeType: string; base64: string }[];
        mailtoBody: string;
      };
    }
    const blob = await res.blob();
    const cd = res.headers.get('content-disposition') ?? '';
    const m = /filename="([^"]+)"/.exec(cd);
    return { blob, fileName: m?.[1] ?? 'timesheet.docx' };
  },
  timesheetMailtoPreview: (data: {
    jobId: number;
    inspectorId: number;
    templateId: number;
    fromDate?: string;
    toDate?: string;
    mode: 'single' | 'per_day';
  }) =>
    request<{ subject: string; body: string; fileNames: string[] }>(
      '/api/timesheet-docs/mailto-preview',
      { method: 'POST', body: JSON.stringify(data) }
    ),

  clients: () => request<Client[]>('/api/clients'),
  releaseNotes: () => request<ReleaseNote[]>('/api/release-notes'),
  locations: (opts?: { all?: boolean }) =>
    request<JobLocation[]>(`/api/locations${opts?.all ? '?all=1' : ''}`),
  createLocation: (name: string) =>
    request<JobLocation>('/api/locations', { method: 'POST', body: JSON.stringify({ name }) }),
  updateLocation: (
    id: number,
    data: { name?: string; active?: boolean; latitude?: number | null; longitude?: number | null }
  ) =>
    request<JobLocation>(`/api/locations/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteLocation: (id: number) => request<{ ok: boolean }>(`/api/locations/${id}`, { method: 'DELETE' }),
  createClient: (data: {
    name: string;
    industry?: string | null;
    location?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    contact?: string | null;
    email?: string | null;
  }) => request<Client>('/api/clients', { method: 'POST', body: JSON.stringify(data) }),
  updateClient: (
    id: number,
    data: {
      name?: string;
      industry?: string | null;
      location?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      contact?: string | null;
      email?: string | null;
    }
  ) => request<Client>(`/api/clients/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  departments: () => request<Department[]>('/api/departments'),
  createDepartment: (data: { name: string; code: string; managerEmail?: string | null }) =>
    request<Department>('/api/departments', { method: 'POST', body: JSON.stringify(data) }),
  updateDepartment: (
    id: number,
    data: { name?: string; code?: string; managerEmail?: string | null }
  ) => request<Department>(`/api/departments/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteDepartments: (departmentIds: number[]) =>
    request<{
      deleted: { id: number; code: string; name: string }[];
      errors: { id: number; error: string }[];
    }>('/api/departments/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ departmentIds }),
    }),
  users: () => request<AppUserAccount[]>('/api/users'),
  createUser: (data: {
    email: string;
    fullName: string;
    role: string;
    password?: string;
    departmentIds?: number[];
  }) => request<AppUserAccount>('/api/users', { method: 'POST', body: JSON.stringify(data) }),
  updateUser: (
    id: number,
    data: {
      fullName?: string;
      role?: string;
      password?: string;
      departmentIds?: number[];
    }
  ) => request<AppUserAccount>(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteUsers: (userIds: number[]) =>
    request<{
      deleted: { id: number; email: string; fullName: string }[];
      errors: { id: number; error: string }[];
    }>('/api/users/bulk-delete', { method: 'POST', body: JSON.stringify({ userIds }) }),
  bulkImportUsers: (data: {
    users: {
      email: string;
      fullName: string;
      role: string;
      departmentCodes?: string[];
    }[];
    resetExistingPasswords?: boolean;
  }) =>
    request<{
      items: {
        id: number;
        email: string;
        fullName: string;
        role: string;
        temporaryPassword: string;
        action: 'created' | 'password_reset' | 'skipped';
      }[];
      errors: { email: string; error: string }[];
    }>('/api/users/bulk-import', { method: 'POST', body: JSON.stringify(data) }),
  resetUserPasswords: (userIds: number[]) =>
    request<{
      items: {
        id: number;
        email: string;
        fullName: string;
        role: string;
        temporaryPassword: string;
      }[];
    }>('/api/users/reset-passwords', { method: 'POST', body: JSON.stringify({ userIds }) }),
  certifications: () => request<Certification[]>('/api/certifications'),
  createCertification: (data: {
    code: string;
    name: string;
    issuer?: string | null;
    validityMonths?: number | null;
  }) => request<Certification>('/api/certifications', { method: 'POST', body: JSON.stringify(data) }),
  updateCertification: (
    id: number,
    data: {
      code?: string;
      name?: string;
      issuer?: string | null;
      validityMonths?: number | null;
    }
  ) => request<Certification>(`/api/certifications/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCertification: (id: number) =>
    request<{ ok: boolean }>(`/api/certifications/${id}`, { method: 'DELETE' }),
  inspectors: () => request<Inspector[]>('/api/inspectors'),
  createInspector: (data: {
    employeeNo: string;
    name: string;
    departmentId: number;
    email?: string | null;
    jobTitle?: string | null;
    hireDate?: string | null;
    baseLocation?: string | null;
    weeklyCapacityHrs?: number;
    qeApproved?: boolean;
    status?: string;
  }) => request<Inspector>('/api/inspectors', { method: 'POST', body: JSON.stringify(data) }),
  updateInspector: (
    id: number,
    data: {
      name?: string;
      departmentId?: number;
      email?: string | null;
      jobTitle?: string | null;
      hireDate?: string | null;
      baseLocation?: string | null;
      highestQualification?: string | null;
      weeklyCapacityHrs?: number;
      qeApproved?: boolean;
      status?: string;
    }
  ) => request<Inspector>(`/api/inspectors/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteInspector: (id: number, opts?: { soft?: boolean }) => {
    const q = opts?.soft ? '?soft=1' : '';
    return request<{ ok: boolean; softDeleted: boolean; id: number; message?: string }>(
      `/api/inspectors/${id}${q}`,
      { method: 'DELETE' }
    );
  },
  bulkImportInspectors: (data: {
    inspectors: {
      employeeNo: string;
      name: string;
      departmentCode: string;
      email?: string | null;
      jobTitle?: string | null;
      status?: string;
      qeApproved?: boolean;
      baseLocation?: string | null;
      hireDate?: string | null;
      highestQualification?: string | null;
      certs?: { code: string; name?: string | null; issuer?: string | null; issuedOn: string; expiresOn: string }[];
    }[];
  }) =>
    request<{
      created: string[];
      updated: string[];
      errors: { employeeNo: string; error: string }[];
      certsSaved?: number;
    }>(
      '/api/inspectors/bulk-import',
      { method: 'POST', body: JSON.stringify(data) }
    ),
  inspector: (id: number) => request<InspectorDetail>(`/api/inspectors/${id}`),
  addInspectorCert: (
    inspectorId: number,
    data: { certificationId: number; issuedOn: string; expiresOn: string }
  ) =>
    request<InspectorCert>(`/api/inspectors/${inspectorId}/certs`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateInspectorCert: (
    inspectorId: number,
    certId: number,
    data: { certificationId?: number; issuedOn?: string; expiresOn?: string }
  ) =>
    request<InspectorCert>(`/api/inspectors/${inspectorId}/certs/${certId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteInspectorCert: (inspectorId: number, certId: number) =>
    request<{ ok: boolean }>(`/api/inspectors/${inspectorId}/certs/${certId}`, { method: 'DELETE' }),
  updateInspectorCosts: (
    inspectorId: number,
    data: { dailyCostUsd: number }
  ) =>
    request<{ dailyCostUsd: number | null }>(
      `/api/inspectors/${inspectorId}/costs`,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      }
    ),
  updateInspectorQeApproved: (inspectorId: number, qeApproved: boolean) =>
    request<{ id: number; qeApproved: boolean }>(`/api/inspectors/${inspectorId}/qe-approved`, {
      method: 'PUT',
      body: JSON.stringify({ qeApproved }),
    }),
  activityLogs: (params?: { jobId?: number; inspectorId?: number }) => {
    const q = new URLSearchParams();
    if (params?.jobId) q.set('jobId', String(params.jobId));
    if (params?.inspectorId) q.set('inspectorId', String(params.inspectorId));
    const qs = q.toString();
    return request<ActivityLog[]>(`/api/activity-logs${qs ? `?${qs}` : ''}`);
  },
  createActivityLog: (data: ActivityLogPayload) =>
    request<ActivityLog>('/api/activity-logs', { method: 'POST', body: JSON.stringify(data) }),
  createActivityLogsBatch: (data: {
    jobId: number;
    inspectorId: number;
    entries: {
      logDate: string;
      hours: number;
      productiveHours: number;
      narrative?: string;
      qualityScore?: number;
    }[];
  }) =>
    request<{ created: ActivityLog[]; skipped: string[] }>('/api/activity-logs/batch', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateActivityLog: (id: number, data: Partial<ActivityLogPayload>) =>
    request<ActivityLog>(`/api/activity-logs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteActivityLog: (id: number) =>
    request(`/api/activity-logs/${id}`, { method: 'DELETE' }),
  leaveRequests: () => request<LeaveRequest[]>('/api/leave'),
  createLeave: (data: LeaveRequestPayload) =>
    request<LeaveRequest>('/api/leave', { method: 'POST', body: JSON.stringify(data) }),
  updateLeave: (id: number, data: Partial<LeaveRequestPayload>) =>
    request<LeaveRequest>(`/api/leave/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  approveLeave: (id: number) =>
    request<LeaveRequest>(`/api/leave/${id}/approve`, { method: 'POST' }),
  deleteLeave: (id: number) => request(`/api/leave/${id}`, { method: 'DELETE' }),
  auditEvents: (params?: { entityType?: string; entityId?: number; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.entityType) q.set('entityType', params.entityType);
    if (params?.entityId) q.set('entityId', String(params.entityId));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return request<AuditEvent[]>(`/api/audit${qs ? `?${qs}` : ''}`);
  },
  planner: (params?: { weekStart?: string; view?: 'day' | 'week' | 'month'; department?: string }) => {
    const q = new URLSearchParams();
    if (params?.weekStart) q.set('weekStart', params.weekStart);
    if (params?.view) q.set('view', params.view);
    if (params?.department) q.set('department', params.department);
    const qs = q.toString();
    return request<PlannerData>(`/api/planner${qs ? `?${qs}` : ''}`);
  },
  notifications: () => request<{ items: AppNotification[]; unreadCount: number }>('/api/notifications'),
  markNotificationRead: (id: number) =>
    request(`/api/notifications/${id}/read`, { method: 'POST' }),
  markAllNotificationsRead: () => request('/api/notifications/read-all', { method: 'POST' }),
  updateJob: (id: number, data: UpdateJobPayload) =>
    request<JobDetail>(`/api/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  reports: (params?: { periodStart?: string; periodEnd?: string; departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.periodStart) q.set('periodStart', params.periodStart);
    if (params?.periodEnd) q.set('periodEnd', params.periodEnd);
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<ReportsData>(`/api/reports/summary${qs ? `?${qs}` : ''}`);
  },
  overdueJobs: (params?: { periodStart?: string; periodEnd?: string; departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.periodStart) q.set('periodStart', params.periodStart);
    if (params?.periodEnd) q.set('periodEnd', params.periodEnd);
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<OverdueJobsReport>(`/api/reports/overdue-jobs${qs ? `?${qs}` : ''}`);
  },
  activityReport: (params?: { periodStart?: string; periodEnd?: string; departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.periodStart) q.set('periodStart', params.periodStart);
    if (params?.periodEnd) q.set('periodEnd', params.periodEnd);
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<ActivityReport>(`/api/reports/activity${qs ? `?${qs}` : ''}`);
  },
  costReport: (params?: { periodStart?: string; periodEnd?: string; departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.periodStart) q.set('periodStart', params.periodStart);
    if (params?.periodEnd) q.set('periodEnd', params.periodEnd);
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<CostReport>(`/api/reports/costs${qs ? `?${qs}` : ''}`);
  },
  map: (params?: { departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<MapData>(`/api/map${qs ? `?${qs}` : ''}`);
  },
  priceChart: (params?: { departmentId?: number }) => {
    const q = new URLSearchParams();
    if (params?.departmentId) q.set('departmentId', String(params.departmentId));
    const qs = q.toString();
    return request<PriceChartData>(`/api/price-chart${qs ? `?${qs}` : ''}`);
  },
  updatePriceChart: (data: { globalDefaultUsd?: number; items?: { jobTypeId: number; priceUsd: number }[] }) =>
    request<PriceChartData>('/api/price-chart', { method: 'PUT', body: JSON.stringify(data) }),
};

export type User = {
  id: number;
  email: string;
  role: string;
  fullName: string;
  inspectorId?: number | null;
  /** Empty = all departments (CM-022). */
  departmentIds?: number[];
};

export type AppUserAccount = {
  id: number;
  email: string;
  fullName: string;
  role: string;
  identityProvider: string;
  createdAt: string;
  departments: Department[];
  allDepartments: boolean;
  temporaryPassword?: string;
};
export type Client = {
  id: number;
  name: string;
  industry?: string | null;
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  contact?: string | null;
  email?: string | null;
};
export type Department = { id: number; name: string; code: string; managerEmail?: string | null };
export type Certification = { id: number; code: string; name: string; issuer?: string | null };
export type InspectorCert = {
  id: number;
  status: string;
  issuedOn: string;
  expiresOn: string;
  certification: Certification;
};

export type ReleaseNote = {
  id: string;
  date: string;
  title: string;
  items: { title: string; body: string }[];
};

export type JobLocation = {
  id: number;
  name: string;
  latitude?: number | null;
  longitude?: number | null;
  active: boolean;
  sortOrder: number;
};

export type Inspector = {
  id: number;
  employeeNo: string;
  name: string;
  email?: string;
  department: Department;
  status: string;
  jobTitle?: string | null;
  qeApproved?: boolean;
  highestQualification?: string | null;
  dailyCostUsd?: number | null;
  dailyBillableUsd?: number | null;
  inspectorCerts?: InspectorCert[];
};

export type JobType = {
  id: number;
  code: string;
  name: string;
  description?: string;
  active?: boolean;
  departmentId?: number;
  department?: Department;
  defaultPriceUsd?: number | null;
  dayRateUsd?: number | null;
  hourRateUsd?: number | null;
  defaultHours?: number | null;
  certRequirements: { certification: Certification; mandatory: boolean }[];
  _count?: { jobs: number };
};

export type JobTypePayload = {
  departmentId: number;
  code: string;
  name: string;
  description?: string;
  certificationIds?: number[];
  defaultPriceUsd?: number | null;
  dayRateUsd?: number | null;
  hourRateUsd?: number | null;
  defaultHours?: number | null;
};

export type Job = {
  id: number; ref: string; title: string; status: string; priority: string;
  startDate: string; endDate: string;
  completedAt?: string;
  estimatedHours?: number;
  client: Client; department: Department;
  jobType?: JobType;
  assignments?: Assignment[];
  proposals?: Proposal[];
  requiresQeApproval?: boolean;
  requiredInspectorCount?: number;
  autoCompleteOnEndDate?: boolean;
  rateBasis?: 'day' | 'hourly';
  agreedPriceUsd?: number | null;
  suggestedPriceUsd?: number | null;
  location?: string | null;
  /** CM-068: staff-entered exact pin (null = use the location's pin). */
  latitude?: number | null;
  longitude?: number | null;
  certSummary?: JobCertSummary;
  /** Pipeline only: latest Cancelled history row (reason / by / when). */
  statusHistory?: { toStatus: string; note?: string | null; createdAt: string; userEmail?: string | null }[];
};

export type JobProgress = {
  scheduledDays: number;
  scheduledStart: string;
  scheduledEnd: string;
  loggedHours: number;
  allocatedHours: number;
  workDaysLogged: number;
  daysRemaining: number;
  daysOverdue: number;
  daysEarly: number;
  timing: JobTiming;
  label: string;
  detail: string;
  isComplete: boolean;
};

export type JobDetail = Job & {
  scope?: string; location?: string; estimatedHours: number;
  closingComments?: string;
  completedAt?: string;
  completedByEmail?: string;
  managerApprovalComment?: string;
  approvedAt?: string;
  approvedByEmail?: string;
  progress?: JobProgress;
  proposals: Proposal[];
  assignments: Assignment[];
  timesheets: Timesheet[];
  certRequirements: { certification: Certification; mandatory: boolean }[];
  statusHistory: { toStatus: string; note?: string; createdAt: string; userEmail?: string }[];
};

export type Proposal = {
  id: number; score: number; rank: number; blocked: boolean;
  blockReasons?: string; warnings?: string;
  inspector: Inspector;
};

export type DuplicateJobHit = {
  id: number;
  ref: string;
  title: string;
  status: string;
  startDate: string;
  endDate: string;
  clientName: string;
  jobTypeName: string | null;
};

export type AssignBand = 'ready' | 'caution' | 'busy';

export type AssignCandidate = {
  id: number;
  employeeNo: string;
  name: string;
  email?: string | null;
  jobTitle?: string | null;
  status: string;
  qeApproved: boolean;
  department: { id: number; name: string; code: string };
  band: AssignBand;
  reasons: string[];
  crossDept: boolean;
  qeOk: boolean;
  certsOk: boolean;
  onLeave: boolean;
  busy: boolean;
  selectable: boolean;
};

export type Assignment = {
  id: number; status: string; role: string; allocatedHours: number;
  rejectReason?: string | null;
  mobDate?: string | null;
  demobDate?: string | null;
  dailyCostUsd?: number | null;
  dailyBillableUsd?: number | null;
  inspector: Inspector; job?: Job;
};

export type CompleteJobMemberPayload = {
  assignmentId: number;
  mobDate?: string | null;
  demobDate?: string | null;
  dailyCostUsd?: number | null;
  dailyBillableUsd?: number | null;
};

export type Timesheet = {
  id: number; ref: string; status: string;
  periodStart: string; periodEnd: string;
  totalHours: number; totalProductiveHours: number;
  inspector: Inspector;
  job?: Job | null;
};

export type TimesheetLine = {
  id?: number;
  logDate: string;
  hours: number;
  productiveHours: number;
  description?: string | null;
};

export type TimesheetDetail = Timesheet & {
  lines: TimesheetLine[];
};

export type TimesheetPreview = {
  inspector: { name: string; employeeNo: string; department: string };
  periodStart: string;
  periodEnd: string;
  totalHours: number;
  totalProductiveHours: number;
  lines: {
    logDate: string;
    jobRef: string;
    jobTitle: string;
    client: string;
    hours: number;
    productiveHours: number;
    narrative?: string | null;
  }[];
};

export type JobsBoardResponse = {
  columns: {
    new: Job[];
    pendingAcceptance: Job[];
    active: Job[];
    pendingApproval: Job[];
    completed: Job[];
    cancelled?: Job[];
  };
  counts: {
    total: number;
    new: number;
    pendingAcceptance: number;
    active: number;
    pendingApproval: number;
    completed: number;
    cancelled?: number;
  };
  all: Job[];
};

/** @deprecated use jobsBoard */
export type PipelineResponse = JobsBoardResponse;

export type CreateJobTeamSlot = {
  inspectorId?: number | null;
  startDate?: string;
  endDate?: string;
  dayRateUsd?: number | null;
};

export type CreateJobPayload = {
  ref: string; title: string; clientId: number; departmentId: number;
  jobTypeId?: number;
  scope?: string; location?: string; startDate: string; endDate: string;
  latitude?: number | null; longitude?: number | null;
  priority?: string; estimatedHours?: number; certificationIds?: number[];
  requiresQeApproval?: boolean;
  requiredInspectorCount?: number;
  autoCompleteOnEndDate?: boolean;
  rateBasis?: 'day' | 'hourly';
  teamSlots?: CreateJobTeamSlot[];
};

export type ActivityLogPayload = {
  jobId: number; inspectorId: number; logDate: string;
  hours: number; productiveHours: number; narrative?: string; qualityScore?: number;
};

export type ActivityLog = ActivityLogPayload & {
  id: number;
  createdAt: string;
  inspector: Inspector;
  job: Job;
};

export type LeaveRequest = {
  id: number;
  type: string;
  status: string;
  startDate: string;
  endDate: string;
  reason?: string | null;
  createdByEmail?: string | null;
  updatedByEmail?: string | null;
  createdAt?: string;
  updatedAt?: string;
  inspector: Inspector;
};

export type LeaveRequestPayload = {
  type: string;
  startDate: string;
  endDate: string;
  reason?: string;
  inspectorId?: number;
};

export type AuditEvent = {
  id: number;
  action: string;
  entityType: string;
  entityId?: number | null;
  payload?: Record<string, unknown> | null;
  createdAt: string;
  user?: { email: string; fullName: string; role: string } | null;
};

export type UtilizationBand = 'available' | 'partial' | 'heavy' | 'full' | 'off';

export type PlannerAllocation = {
  id: string;
  inspectorId: number;
  kind: 'job' | 'leave' | 'training';
  title: string;
  ref?: string;
  start: string;
  end: string;
  hoursPerDay: number;
  location?: string;
  priority?: string;
  jobId?: number;
};

export type PlannerConflict = {
  inspectorId: number;
  inspectorName: string;
  date: string;
  type: 'double-booking' | 'leave-overlap' | 'training-overlap' | 'over-capacity';
  detail: string;
  hours: number;
};

export type PlannerData = {
  view: string;
  anchor: string;
  weekStart: string;
  weekEnd: string;
  days: string[];
  departments: string[];
  capacity: {
    totalCapacity: number;
    booked: number;
    onLeave: number;
    onTraining: number;
    available: number;
    utilization: number;
  };
  conflicts: PlannerConflict[];
  inspectors: {
    id: number;
    name: string;
    employeeNo: string;
    department: string;
    status: string;
    utilization: number;
    weeklyCapacityHrs: number;
    allocations: PlannerAllocation[];
    dayBands: { date: string; band: UtilizationBand; hours: number }[];
  }[];
};

/** @deprecated use PlannerData */
export type PlannerWeek = PlannerData;

export type AppNotification = {
  id: number;
  title: string;
  body: string;
  link?: string | null;
  read: boolean;
  createdAt: string;
};

export type InspectorDetail = Inspector & {
  baseLocation?: string | null;
  hireDate?: string | null;
  yearsExperience?: number;
  weeklyCapacityHrs?: number;
  costHistory?: InspectorCostHistory[];
  assignments: {
    id: number;
    status: string;
    role: string;
    allocatedHours: number;
    job: Job;
  }[];
  leaveRequests: LeaveRequest[];
  activityLogs: ActivityLog[];
  stats: {
    activeAssignments: number;
    allocatedHours: number;
    totalAssignments: number;
    certCount: number;
  };
};

export type InspectorCostHistory = {
  id: number;
  dailyCostUsd: number | null;
  dailyBillableUsd: number | null;
  changedByEmail?: string | null;
  createdAt: string;
};

export type UpdateJobPayload = {
  title?: string;
  scope?: string;
  location?: string;
  latitude?: number | null;
  longitude?: number | null;
  startDate?: string;
  endDate?: string;
  priority?: string;
  estimatedHours?: number;
  clientId?: number;
  departmentId?: number;
  jobTypeId?: number | null;
  requiresQeApproval?: boolean;
  autoCompleteOnEndDate?: boolean;
  rateBasis?: 'day' | 'hourly';
  agreedPriceUsd?: number | null;
};

export type DepartmentOverview = {
  id: number;
  name: string;
  code: string;
  managerEmail?: string | null;
  inspectorCount: number;
  activeJobs: number;
  openJobs: number;
  workloadPct: number;
  allocatedHours: number;
};

export type CompetencyData = {
  certifications: Certification[];
  /** Catalog qualifications not used by this department (can be shown on demand). */
  otherCertifications?: Certification[];
  inspectors: {
    id: number;
    employeeNo: string;
    name: string;
    department: string;
    certs: {
      id: number;
      certificationId: number;
      code: string;
      name: string;
      status: string;
      expiresOn: string;
      issuedOn: string;
      daysToExpiry: number;
    }[];
  }[];
  coverage: { code: string; name: string; holders: number; expiring: number }[];
  expiringList: {
    inspector: string;
    employeeNo: string;
    department: string;
    code: string;
    expires: string;
    status: string;
    days: number;
  }[];
  gaps: { code: string; name: string; holders: number }[];
  stats: {
    coveragePct: number;
    certCount: number;
    inspectorCount: number;
    expiringSoon: number;
    expired: number;
  };
};

export type OperationsDashboardData = {
  departmentId?: number | null;
  kpis: {
    openJobs: number;
    activeInspectors: number;
    activeJobs: number;
    expiringCerts: number;
    utilization: number;
  };
  utilizationSeries: { day: string; value: number }[];
  deptLoad: { dept: string; load: number }[];
  upcomingJobs: {
    id: number;
    ref: string;
    title: string;
    client: string;
    department: string;
    startDate: string;
    endDate: string;
    status: string;
    assigned: number;
    required: number;
  }[];
  recentActivity: {
    id: number;
    jobRef: string;
    jobTitle: string;
    inspector: string;
    logDate: string;
    hours: number;
    narrative?: string | null;
  }[];
  actionItems: { type: string; title: string; detail: string; link?: string }[];
};

export type InspectorPerformanceBand =
  | 'insufficient_data'
  | 'on_track'
  | 'at_risk'
  | 'overperforming'
  | 'underperforming';

export type InspectorPerformanceRow = {
  id: number;
  employeeNo: string;
  name: string;
  department: string;
  band: InspectorPerformanceBand;
  bandReason: string;
  hasRatingData: boolean;
  utilizationPct: number;
  loggedHours: number;
  allocatedHours: number;
  workDaysLogged: number;
  businessDays: number;
  fullyEngaged: boolean;
  activeJobs: number;
  completedJobs: number;
  onTimeCompletions: number;
  earlyCompletions: number;
  lateCompletions: number;
  onTimeRatePct: number | null;
  overdueActiveJobs: number;
  chronicOverdueJobs: number;
  maxOverdueDays: number;
  acceptanceRatePct: number | null;
  assignmentsAccepted: number;
  assignmentsRejected: number;
  score: number;
  highlights: string[];
};

export type ReportOverdueJob = {
  jobId: number;
  ref: string;
  title: string;
  client: string;
  department: string;
  inspectorId: number;
  inspectorName: string;
  plannedEnd: string;
  completedAt: string | null;
  daysLate: number;
  status: string;
  overdueType: 'active_overdue' | 'late_completed';
};

export type OverdueJobsReport = {
  period: { start: string; end: string };
  total: number;
  activeOverdue: number;
  lateCompleted: number;
  items: ReportOverdueJob[];
  trend?: OverdueTrendPoint[];
};

export type ProductivityTrendPoint = {
  start: string;
  end: string;
  label: string;
  utilizationPct: number;
  onTimeRatePct: number | null;
  overdueCount: number;
  completedJobs: number;
};

export type OverdueTrendPoint = {
  start: string;
  end: string;
  label: string;
  total: number;
  activeOverdue: number;
  lateCompleted: number;
};

export type ReportsData = {
  period: { start: string; end: string; businessDays: number };
  methodology?: {
    benchmarks: Record<string, number>;
    rules: string[];
  };
  scorecard: {
    utilization: number;
    onTimeLogs: number | null;
    compliance: number;
    activeInspectors: number;
    expiringCerts: number;
    cancelledJobs?: number;
  };
  cancelledJobs?: {
    count: number;
    items: {
      jobId: number;
      ref: string;
      title: string;
      client: string;
      department: string;
      departmentCode: string;
      startDate: string;
      endDate: string;
      cancelledAt: string;
      cancelledBy?: string | null;
      reason?: string | null;
    }[];
  };
  performance: {
    period: { start: string; end: string; businessDays: number };
    methodology?: {
      benchmarks: Record<string, number>;
      rules: string[];
    };
    scorecard: {
      avgUtilization: number;
      avgOnTime: number | null;
      avgAcceptance: number | null;
      fullyEngagedCount: number;
      inspectorCount: number;
      overperformingCount: number;
      underperformingCount: number;
      atRiskCount: number;
    };
    inspectors: InspectorPerformanceRow[];
    overperforming: InspectorPerformanceRow[];
    underperforming: InspectorPerformanceRow[];
    atRisk: InspectorPerformanceRow[];
    onTimeFinishers: InspectorPerformanceRow[];
    fullyEngaged: InspectorPerformanceRow[];
  };
  overdueJobs?: Omit<OverdueJobsReport, 'period'>;
  productivityTrend?: ProductivityTrendPoint[];
};

export type ActivityReportItem = {
  id: number;
  logDate: string;
  hours: number;
  productiveHours: number;
  narrative?: string | null;
  inspectorId: number;
  inspectorName: string;
  employeeNo: string;
  inspectorDepartment?: string;
  jobId: number;
  jobRef: string;
  jobTitle: string;
  jobStatus: string;
  jobDepartment?: string;
  client: string;
};

export type ActivityReport = {
  period: { start: string; end: string };
  totals: { entries: number; hours: number; productiveHours: number; inspectors: number; jobs: number };
  items: ActivityReportItem[];
};

export type CostReportInspector = {
  inspectorId: number;
  inspectorName: string;
  employeeNo: string;
  hours: number;
  costQar: number;
  billableQar: number;
  revenueQar: number;
  marginQar: number;
  jobs: number;
};

export type CostReportJob = {
  jobId: number;
  jobRef: string;
  jobTitle: string;
  jobStatus: string;
  client: string;
  inspectorId: number;
  inspectorName: string;
  employeeNo: string;
  hours: number;
  dailyCostUsd: number | null;
  dailyBillableUsd: number | null;
  rateSource: 'assignment' | 'current' | 'none';
  costQar: number;
  billableQar: number;
  agreedPriceUsd: number | null;
  revenueQar: number | null;
  marginQar: number | null;
};

export type CostReport = {
  period: { start: string; end: string };
  methodology: { hoursPerDay: number; notes: string[] };
  totals: {
    hours: number;
    costQar: number;
    billableQar: number;
    revenueQar: number;
    marginQar: number;
    inspectors: number;
    jobs: number;
  };
  inspectors: CostReportInspector[];
  jobs: CostReportJob[];
};

export type MapStage = 'new' | 'active' | 'completed';

export type MapClient = {
  id: number;
  name: string;
  location?: string | null;
  latitude: number | null;
  longitude: number | null;
  openJobCount: number;
  counts: { new: number; active: number; completed: number };
  primaryStage: MapStage | null;
};

export type MapJob = {
  id: number;
  ref: string;
  title: string;
  status: string;
  stage: MapStage;
  location?: string | null;
  clientId: number;
  clientName: string;
  departmentId?: number;
  latitude: number;
  longitude: number;
  /** job = coordinates on the job; site = job location's pin; client = approximate (client address). */
  pinSource?: 'job' | 'site' | 'client';
  inspectors?: { id: number; name: string; employeeNo: string }[];
};

export type MapData = {
  clients: MapClient[];
  jobs: MapJob[];
  /** Open/completed jobs with no pin at all (no coordinates, unknown location, client without address). */
  unpinnedJobs?: number;
};

export type PriceChartData = {
  globalDefaultUsd: number;
  items: {
    jobTypeId: number;
    code: string;
    name: string;
    departmentId?: number;
    departmentName?: string;
    priceUsd: number | null;
  }[];
};

export type InvoiceJobRow = {
  id: number;
  ref: string;
  title: string;
  status: string;
  clientName: string;
  departmentId: number;
  departmentName: string;
  endDate: string;
  invoiceState: string;
  invoiceNo: string | null;
  invoiceNotes: string | null;
  invoiceUpdatedAt: string | null;
};

export type InvoiceImportRow = {
  id: number;
  fileName: string;
  uploadedByEmail: string | null;
  rowCount: number;
  matchedCount: number;
  unknownRefs: string | null;
  notes: string | null;
  createdAt: string;
};

export type TimesheetPlaceholder = {
  id: number;
  key: string;
  label: string;
  description: string | null;
  sampleValue: string | null;
  active: boolean;
};

export type TimesheetDocTemplate = {
  id: number;
  name: string;
  description: string | null;
  format: string;
  fileName: string;
  active: boolean;
  createdByEmail: string | null;
  createdAt: string;
};
