const BASE = import.meta.env.VITE_API_URL || '';

let token: string | null = localStorage.getItem('token');

export function setToken(t: string | null) {
  token = t;
  if (t) localStorage.setItem('token', t);
  else localStorage.removeItem('token');
}

export function getToken() {
  return token;
}

async function request<T = unknown>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options?.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${BASE}${path}`, { ...options, headers });

  if (res.status === 401) {
    setToken(null);
    window.location.href = '/login';
    throw new Error('Unauthorized');
  }

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Request failed: ${res.status}`);
  }
  return data as T;
}

export const api = {
  // Auth
  login: (phone: string, password: string) =>
    request<{ accessToken: string; user: { id: string; nickname: string; role: string } }>('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ phone, password }),
    }),

  // Dashboard
  stats: () => request<{ stats: DashboardStats }>('/admin/stats'),

  // Users
  users: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<{ users: User[]; pagination: Pagination }>(`/admin/users${qs}`);
  },
  user: (id: string) => request<{ user: UserDetail }>(`/admin/users/${id}`),
  updateUser: (id: string, data: Record<string, unknown>) =>
    request(`/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  banUser: (id: string, reason: string) =>
    request(`/admin/users/${id}/ban`, { method: 'POST', body: JSON.stringify({ reason }) }),

  // Requests
  requests: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<{ requests: HelpRequestItem[]; pagination: Pagination }>(`/admin/requests${qs}`);
  },
  request: (id: string) => request<{ request: HelpRequestDetail }>(`/admin/requests/${id}`),

  // Complaints
  complaints: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<{ complaints: ComplaintItem[]; pagination: Pagination }>(`/admin/complaints${qs}`);
  },
  resolveComplaint: (id: string, status: string, resolution?: string) =>
    request(`/admin/complaints/${id}`, { method: 'PATCH', body: JSON.stringify({ status, resolution }) }),

  // Audit Log
  auditLog: (params?: Record<string, string>) => {
    const qs = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<{ logs: AuditLogItem[]; pagination: Pagination }>(`/admin/audit-log${qs}`);
  },

  // Communities
  communities: () => request<{ communities: Community[] }>('/admin/communities'),
  createCommunity: (data: { code: string; name: string; description?: string }) =>
    request('/admin/communities', { method: 'POST', body: JSON.stringify(data) }),
  updateCommunity: (id: string, data: Record<string, unknown>) =>
    request(`/admin/communities/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
};

// Types
export interface Pagination { page: number; limit: number; total: number; pages: number }
export interface DashboardStats {
  users: { total: number; helpers: number };
  requests: { total: number; active: number; byType: Record<string, number>; byStatus: Record<string, number> };
  complaints: { pending: number };
}
export interface User {
  id: string; phone: string; nickname: string; role: string;
  verificationLevel: string; luminanceScore: number; isHelper: boolean;
  communityCode: string | null; createdAt: string;
}
export interface UserDetail extends User {
  emergencyContacts: { id: string; name: string; phone: string; relation: string | null }[];
  helpRequestsMade: { id: string; type: string; status: string; createdAt: string }[];
  helpRequestsAccepted: { id: string; type: string; status: string; createdAt: string }[];
}
export interface HelpRequestItem {
  id: string; type: string; status: string; materialType: string | null;
  latitude: number; longitude: number; createdAt: string;
  requester: { id: string; nickname: string; phone: string };
  helper: { id: string; nickname: string; phone: string } | null;
  _count: { complaints: number; evidenceRecords: number };
}
export interface HelpRequestDetail extends HelpRequestItem {
  timelineEvents: { id: string; action: string; actorId: string | null; metadata: unknown; createdAt: string }[];
  evidenceRecords: { id: string; type: string; sha256Hash: string | null; retainUntil: string; createdAt: string }[];
  complaints: { id: string; reason: string; status: string }[];
}
export interface ComplaintItem {
  id: string; reason: string; description: string | null; status: string;
  resolution: string | null; createdAt: string;
  complainant: { id: string; nickname: string; phone: string };
  respondent: { id: string; nickname: string; phone: string };
  request: { id: string; type: string; status: string };
}
export interface AuditLogItem {
  id: string; action: string; target: string; metadata: unknown;
  ipAddress: string | null; createdAt: string;
  actor: { id: string; nickname: string; phone: string };
}
export interface Community {
  id: string; code: string; name: string; description: string | null;
  maxMembers: number | null; isActive: boolean; createdAt: string;
  memberCount: number;
}
