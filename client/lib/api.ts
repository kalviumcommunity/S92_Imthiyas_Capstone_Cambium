import {
  apiFetch,
  extractApiErrorMessage,
  generateRequestId,
  resolveApiBase,
  resolveApiV1Base,
} from "./http-client";

export const API_BASE = resolveApiBase();

function getAuthHeaders(): HeadersInit {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("cambium_token") || localStorage.getItem("cambium_access_token");
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }
  return headers;
}

export interface ResearchOpportunity {
  id: string;
  title: string;
  type: "Grant" | "CFP" | "Journal" | "Paper";
  organization: string;
  deadline?: string;
  description?: string;
  link?: string;
  tags?: Array<{ id: string; name: string }>;
  createdBy?: { id: string; username: string; fullName: string };
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityStats {
  total: number;
  grants: number;
  cfps: number;
  journals: number;
  papers: number;
}

export interface BookmarkItem {
  id: string;
  userId: string;
  opportunityId: string;
  createdAt: string;
  opportunity?: ResearchOpportunity;
}

// 1. Opportunities API
export async function getOpportunities(params?: {
  type?: string;
  tag?: string;
  search?: string;
}): Promise<ResearchOpportunity[]> {
  try {
    const query = new URLSearchParams();
    if (params?.type && params.type !== "All") query.append("type", params.type);
    if (params?.tag) query.append("tag", params.tag);
    if (params?.search) query.append("search", params.search);

    const res = await apiFetch(`${API_BASE}/research-opportunities?${query.toString()}`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function hybridSearchOpportunities(params: {
  q: string;
  limit?: number;
  type?: string;
  funder?: string;
}): Promise<any> {
  const query = new URLSearchParams();
  if (params.q) query.append("q", params.q);
  if (params.limit) query.append("limit", String(params.limit));
  if (params.type && params.type !== "All") query.append("type", params.type);
  if (params.funder) query.append("funder", params.funder);

  const res = await apiFetch(`${API_BASE}/research-opportunities/hybrid?${query.toString()}`);
  if (!res.ok) throw new Error("Hybrid search failed");
  return res.json();
}

export async function chatWithAssistant(payload: {
  messages: Array<{ role: string; content: string }>;
  context?: any;
}): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/assistant/chat`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson?.message || `Assistant request failed (HTTP ${res.status})`);
  }
  return res.json();
}

export async function getOpportunityStats(): Promise<OpportunityStats> {
  try {
    const res = await apiFetch(`${API_BASE}/research-opportunities/stats`);
    if (!res.ok) return { total: 0, grants: 0, cfps: 0, journals: 0, papers: 0 };
    const json = await res.json();
    return json.stats || { total: 0, grants: 0, cfps: 0, journals: 0, papers: 0 };
  } catch {
    return { total: 0, grants: 0, cfps: 0, journals: 0, papers: 0 };
  }
}

export async function createOpportunity(data: {
  title: string;
  type: "Grant" | "CFP" | "Journal" | "Paper";
  organization: string;
  deadline?: string;
  description?: string;
  link?: string;
  tags?: string[];
}): Promise<ResearchOpportunity> {
  const res = await apiFetch(`${API_BASE}/research-opportunities`, {
    method: "POST",
    body: JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || "Failed to create opportunity");
  return json.data;
}

export async function deleteOpportunity(id: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/research-opportunities/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete opportunity");
}

// 2. Bookmarks API (routed via apiFetch for credentials, X-Request-Id & token rotation)
export async function getMyBookmarks(): Promise<BookmarkItem[]> {
  const res = await apiFetch(`${API_BASE}/bookmarks/my/list`);
  if (!res.ok) return [];
  const json = await res.json();
  return json.data || [];
}

export async function toggleBookmark(opportunityId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/bookmarks`, {
    method: "POST",
    body: JSON.stringify({ opportunity: opportunityId }),
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.message || "Failed to bookmark");
  }
}

export async function removeBookmark(bookmarkId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/bookmarks/${bookmarkId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to remove bookmark");
}

export async function removeBookmarkByOpportunity(opportunityId: string): Promise<void> {
  const res = await apiFetch(`${API_BASE}/bookmarks/opportunity/${opportunityId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(json.message || "Failed to remove bookmark");
  }
}

// 3. Auth API
export function sanitizeUsernameFromEmail(email: string): string {
  const localPart = (email.split("@")[0] || "scholar")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "")
    .toLowerCase();
  const base = localPart.length >= 3 ? localPart : `${localPart || "usr"}_scholar`;
  return base.slice(0, 50);
}

export function warmUpBackend(): void {
  if (typeof window === "undefined") return;
  fetch(`${resolveApiV1Base()}/network/ping`, {
    method: "GET",
    mode: "cors",
    keepalive: true,
  }).catch(() => {});
}

export async function loginUser(credentials: {
  usernameOrEmail: string;
  password: string;
  totpCode?: string;
}) {
  const identifier = credentials.usernameOrEmail.trim();
  const payload: Record<string, string> = identifier.includes("@")
    ? { email: identifier, username: identifier, password: credentials.password }
    : { username: identifier, password: credentials.password };
  if (credentials.totpCode?.trim()) {
    payload.totpCode = credentials.totpCode.trim();
  }

  const res = await apiFetch(`${API_BASE}/auth/login`, {
    method: "POST",
    timeoutMs: 45000,
    maxRetries: 1,
    skipAuthRefresh: true,
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(extractApiErrorMessage(json, `Sign-in failed (HTTP ${res.status}).`)) as Error & { code?: string };
    if (typeof json?.code === "string") err.code = json.code;
    throw err;
  }
  return json;
}

export async function registerUser(data: {
  username: string;
  email: string;
  password: string;
  fullName: string;
  institution?: string;
  researchInterests?: string[];
  inviteToken?: string;
}) {
  const res = await apiFetch(`${API_BASE}/auth/register`, {
    method: "POST",
    timeoutMs: 45000,
    maxRetries: 1,
    skipAuthRefresh: true,
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(data),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Registration failed (HTTP ${res.status}).`));
  }
  return json;
}

export async function googleAuthenticate(payload: {
  access_token?: string;
  token?: string;
  email?: string;
  fullName?: string;
  name?: string;
  picture?: string;
  googleId?: string;
}) {
  const res = await apiFetch(`${API_BASE}/auth/google`, {
    method: "POST",
    timeoutMs: 45000,
    maxRetries: 1,
    skipAuthRefresh: true,
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Google authentication failed (HTTP ${res.status}).`));
  }
  return json;
}

export async function orcidAuthenticate(payload: {
  orcid: string;
  fullName?: string;
  institution?: string;
  researchInterests?: string[];
}) {
  const res = await apiFetch(`${API_BASE}/auth/orcid`, {
    method: "POST",
    timeoutMs: 45000,
    maxRetries: 1,
    skipAuthRefresh: true,
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `ORCID authentication failed (HTTP ${res.status}).`));
  }
  return json;
}

export async function githubAuthenticate(payload: { code: string; redirectUri?: string }) {
  const res = await apiFetch(`${API_BASE}/auth/github`, {
    method: "POST",
    timeoutMs: 45000,
    maxRetries: 1,
    skipAuthRefresh: true,
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `GitHub authentication failed (HTTP ${res.status}).`));
  }
  return json;
}

export async function requestPasswordResetOtp(email: string) {
  const res = await apiFetch(`${API_BASE}/auth/forgot-password`, {
    method: "POST",
    timeoutMs: 30000,
    maxRetries: 0,
    skipAuthRefresh: true,
    body: JSON.stringify({ email }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Unable to send verification code (HTTP ${res.status}).`));
  }
  return json as { success: boolean; message: string; deliveryMode?: string; cooldownSeconds?: number };
}

export async function verifyPasswordResetOtp(email: string, otp: string) {
  const res = await apiFetch(`${API_BASE}/auth/verify-otp`, {
    method: "POST",
    timeoutMs: 30000,
    maxRetries: 0,
    skipAuthRefresh: true,
    body: JSON.stringify({ email, otp }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Invalid verification code (HTTP ${res.status}).`));
  }
  return json as { success: boolean; resetToken: string; message: string };
}

export async function completePasswordReset(resetToken: string, newPassword: string) {
  const res = await apiFetch(`${API_BASE}/auth/reset-password`, {
    method: "POST",
    timeoutMs: 30000,
    maxRetries: 0,
    skipAuthRefresh: true,
    body: JSON.stringify({ resetToken, newPassword }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Password reset failed (HTTP ${res.status}).`));
  }
  return json as { success: boolean; message: string };
}

export async function changePassword(payload: {
  currentPassword: string;
  newPassword: string;
}) {
  const res = await apiFetch(`${API_BASE}/auth/change-password`, {
    method: "POST",
    timeoutMs: 30000,
    maxRetries: 0,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Password update failed (HTTP ${res.status}).`));
  }
  return json;
}

export async function samlMockAuthenticate(payload: {
  eppn: string;
  fullName?: string;
  affiliation?: string;
}) {
  const res = await apiFetch(`${API_BASE}/auth/saml/mock-idp`, {
    method: "POST",
    timeoutMs: 30000,
    maxRetries: 0,
    skipAuthRefresh: true,
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      extractApiErrorMessage(
        json,
        res.status === 403
          ? "Institutional SAML IdP requires university metadata onboarding in production. Sign in with Google, ORCID iD, or your email account."
          : `Institutional SSO failed (HTTP ${res.status}).`,
      ),
    );
  }
  return json;
}

const api = {
  get: async (endpoint: string, config?: any) => {
    const formatted = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await apiFetch(`${API_BASE}${formatted}`, {
      method: "GET",
      headers: config?.headers,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw { response: { data: error, status: res.status } };
    }
    const data = await res.json();
    return { data };
  },
  post: async (endpoint: string, body: any, config?: any) => {
    const formatted = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await apiFetch(`${API_BASE}${formatted}`, {
      method: "POST",
      headers: config?.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw { response: { data: error, status: res.status } };
    }
    const data = await res.json();
    return { data };
  },
  put: async (endpoint: string, body: any, config?: any) => {
    const formatted = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await apiFetch(`${API_BASE}${formatted}`, {
      method: "PUT",
      headers: config?.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw { response: { data: error, status: res.status } };
    }
    const data = await res.json();
    return { data };
  },
  patch: async (endpoint: string, body: any, config?: any) => {
    const formatted = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await apiFetch(`${API_BASE}${formatted}`, {
      method: "PATCH",
      headers: config?.headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw { response: { data: error, status: res.status } };
    }
    const data = await res.json();
    return { data };
  },
  delete: async (endpoint: string, config?: any) => {
    const formatted = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
    const res = await apiFetch(`${API_BASE}${formatted}`, {
      method: "DELETE",
      headers: config?.headers,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({}));
      throw { response: { data: error, status: res.status } };
    }
    const data = await res.json();
    return { data };
  },
};

export default api;

// ─── Research Artifacts & File Uploads API (Curriculum M2.14) ───────────────

export interface UploadedArtifact {
  id: string;
  originalName: string;
  fileName?: string;
  mimeType: string;
  sizeBytes: number;
  sizeFormatted: string;
  sha256Hash: string;
  uploadedAt: string;
  status: "verified" | "processing" | "indexed";
}

export async function uploadArtifact(file: File): Promise<UploadedArtifact> {
  const formData = new FormData();
  formData.append("file", file);

  const headers: HeadersInit = {};
  if (typeof window !== "undefined") {
    const token = localStorage.getItem("cambium_token");
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const sizeFormatted =
    file.size < 1024
      ? `${file.size} B`
      : file.size < 1024 * 1024
      ? `${(file.size / 1024).toFixed(1)} KB`
      : `${(file.size / (1024 * 1024)).toFixed(1)} MB`;

  const res = await apiFetch(`${API_BASE}/upload`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(
      errJson?.message || `Upload rejected (HTTP ${res.status}). Check file type and 50 MB size limit.`,
    );
  }

  const json = await res.json();
  const serverData = json.data;
  const artifact: UploadedArtifact = {
    id: serverData.id,
    originalName: serverData.originalName,
    fileName: serverData.fileName,
    mimeType: serverData.mimeType,
    sizeBytes: serverData.sizeBytes,
    sizeFormatted: serverData.sizeFormatted || sizeFormatted,
    sha256Hash: serverData.sha256Hash,
    uploadedAt: serverData.uploadedAt,
    status: "verified",
  };
  persistLocalArtifact(artifact);
  return artifact;
}

export async function uploadArtifactsBatch(files: File[]): Promise<UploadedArtifact[]> {
  const results = await Promise.all(files.map((f) => uploadArtifact(f)));
  return results;
}

export function getLocalArtifacts(): UploadedArtifact[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("cambium_workspace_artifacts");
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function persistLocalArtifact(artifact: UploadedArtifact) {
  if (typeof window === "undefined") return;
  try {
    const current = getLocalArtifacts();
    const updated = [artifact, ...current.filter((a) => a.id !== artifact.id)];
    localStorage.setItem("cambium_workspace_artifacts", JSON.stringify(updated));
  } catch {
    // Ignore localStorage quota errors
  }
}

export interface AuditLogItem {
  id: string;
  entityName: string;
  entityId: string;
  action: string;
  userId?: string;
  payload: Record<string, any>;
  previousHash: string;
  currentHash: string;
  createdAt: string;
}

export interface AuditVerificationResult {
  status: "INTACT" | "TAMPERED" | "NO_RECORDS";
  totalBlocksVerified: number;
  genesisHash: string;
  latestHash: string;
  merkleRoot: string;
  tamperedIndex: number | null;
  verifiedAt: string;
  complianceStandard: string;
}

export async function getAuditLogs(params?: {
  limit?: number;
  offset?: number;
  action?: string;
  entityName?: string;
}): Promise<{ logs: AuditLogItem[]; total: number }> {
  const query = new URLSearchParams();
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.offset) query.set("offset", String(params.offset));
  if (params?.action) query.set("action", params.action);
  if (params?.entityName) query.set("entityName", params.entityName);

  const res = await apiFetch(`${API_BASE}/audit?${query.toString()}`);
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(
      errJson?.message ||
        (res.status === 403
          ? "Institutional leadership or compliance role required to inspect audit logs."
          : `Failed to retrieve audit logs (HTTP ${res.status}).`),
    );
  }
  return await res.json();
}

export async function verifyAuditLedger(): Promise<AuditVerificationResult> {
  const res = await apiFetch(`${API_BASE}/audit/verify`);
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(
      errJson?.message ||
        (res.status === 403
          ? "Institutional leadership or compliance role required to verify the audit chain."
          : `Audit ledger verification failed (HTTP ${res.status}).`),
    );
  }
  return await res.json();
}

export async function exportSignedLedgerProof(): Promise<any> {
  const res = await apiFetch(`${API_BASE}/audit/export`);
  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(
      errJson?.message ||
        (res.status === 403
          ? "Institutional leadership or compliance role required to export signed ledger proofs."
          : `Signed audit proof export failed (HTTP ${res.status}).`),
    );
  }
  return await res.json();
}




// ─── Research Contributions & Attribution Ledger (Evidence-Based System) ──────

export type ContributionEventType =
  | "MANUSCRIPT_PUBLISHED"
  | "PREPRINT_RELEASE"
  | "DATASET_RELEASE"
  | "SOFTWARE_RELEASE"
  | "EXPERIMENT_MILESTONE"
  | "METHOD_STEP"
  | "PEER_REVIEW_CONFIRMED"
  | "GRANT_AWARD"
  | "GRANT_SUBMISSION"
  | "PROTOCOL_APPROVAL";

export type ContributionSource = "CAMBIUM" | "ORCID" | "GITHUB" | "MANUAL_CONFIRMED";
export type ContributionVerificationStatus = "VERIFIED" | "CONFIRMED" | "UNVERIFIED";
export type ContributionVisibility = "PUBLIC" | "LAB_ONLY" | "PRIVATE";

export interface ResearchContributionItem {
  id: string;
  actorId: string;
  projectId?: string;
  outputRef?: string;
  title: string;
  eventType: ContributionEventType;
  occurredAt: string;
  source: ContributionSource;
  externalId?: string;
  evidenceUrl?: string;
  verificationStatus: ContributionVerificationStatus;
  visibility: ContributionVisibility;
  creditRoles?: string[];
  metadata?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface DailyHeatmapCell {
  date: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  eventIds: string[];
}

export interface ContributionSummaryResponse {
  actorId: string;
  year: number | "all";
  timezone: string;
  metrics: {
    totalContributions: number; // Pillar 1: Total eligible research events
    activeDays: number; // Pillar 2: Distinct calendar days with >= 1 contribution
    distinctOutputs: number; // Pillar 3: Distinct research works/artifacts
    activeMonths: number;
    longestActiveStreakDays: number;
    currentActiveStreakDays: number;
  };
  impact: {
    // Pillar 4: Scholarly Impact (strictly separated, never blended into contribution velocity)
    totalCitations: number;
    hIndex: number;
    i10Index: number;
    source: string;
    statement: string;
  };
  byType: Record<string, number>;
  monthlyTotals: Array<{
    month: string;
    count: number;
    activeDays: number;
  }>;
  dailyHeatmap: DailyHeatmapCell[];
  githubIntegration: {
    connected: boolean;
    configuredRepoCount: number;
    message: string;
  };
}

export async function getContributions(params?: {
  actorId?: string;
  year?: number;
  eventType?: string;
  startDate?: string;
  endDate?: string;
}): Promise<ResearchContributionItem[]> {
  const query = new URLSearchParams();
  if (params?.actorId) query.append("actorId", params.actorId);
  if (params?.year) query.append("year", String(params.year));
  if (params?.eventType) query.append("eventType", params.eventType);
  if (params?.startDate) query.append("startDate", params.startDate);
  if (params?.endDate) query.append("endDate", params.endDate);

  try {
    const res = await apiFetch(`${API_BASE}/contributions?${query.toString()}`);
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback if offline
  }

  return [];
}

export async function getContributionSummary(params?: {
  actorId?: string;
  year?: number;
  timezone?: string;
}): Promise<ContributionSummaryResponse> {
  const query = new URLSearchParams();
  if (params?.actorId) query.append("actorId", params.actorId);
  if (params?.year) query.append("year", String(params.year));
  if (params?.timezone) query.append("timezone", params.timezone);

  try {
    const res = await apiFetch(`${API_BASE}/contributions/summary?${query.toString()}`);
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Fallback if offline
  }

  // Honest empty-state fallback when contribution API is unreachable (never fabricates citations/h-index)
  return {
    actorId: params?.actorId || "",
    year: params?.year || 2026,
    timezone: params?.timezone || "UTC",
    metrics: {
      totalContributions: 0,
      activeDays: 0,
      distinctOutputs: 0,
      activeMonths: 0,
      longestActiveStreakDays: 0,
      currentActiveStreakDays: 0,
    },
    impact: {
      totalCitations: 0,
      hIndex: 0,
      i10Index: 0,
      source: "Unavailable — API unreachable",
      statement:
        "Contribution and citation telemetry could not be retrieved from the server.",
    },
    byType: {},
    monthlyTotals: [],
    dailyHeatmap: [],
    githubIntegration: {
      connected: false,
      configuredRepoCount: 0,
      message:
        "No external GitHub repository connected. Connect an institutional or personal GitHub account in Settings to sync tagged software releases and research code milestones.",
    },
  };
}

export async function createManualContribution(payload: {
  title: string;
  eventType: ContributionEventType;
  occurredAt: string;
  outputRef?: string;
  projectId?: string;
  evidenceUrl?: string;
  creditRoles?: string[];
  visibility?: ContributionVisibility;
  metadata?: Record<string, any>;
}): Promise<ResearchContributionItem> {
  const res = await apiFetch(`${resolveApiBase()}/contributions`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errorJson = await res.json().catch(() => ({}));
    throw new Error(
      errorJson.message || `Failed to record contribution (${res.status})`
    );
  }
  return res.json();
}

export async function deleteContribution(id: string): Promise<{ success: boolean }> {
  const res = await apiFetch(`${API_BASE}/contributions/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Failed to delete contribution (${res.status})`);
  }
  return res.json();
}

// 7. Workspace Real-Time Collaboration, Projects & Persistent Notifications API
export interface WorkspaceCommentItem {
  id: string;
  projectId: string;
  authorId: string;
  sectionId?: string;
  parentId?: string;
  content: string;
  isResolved: boolean;
  createdAt: string;
  updatedAt: string;
  author?: {
    id: string;
    fullName?: string;
    username?: string;
    avatar?: string;
  };
}

export interface PersistentNotificationItem {
  id: string;
  userId: string;
  opportunityId?: string;
  projectId?: string;
  type: string;
  title?: string;
  link?: string;
  message: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

function getApiV1Base(): string {
  return resolveApiV1Base();
}

export async function getProjectComments(projectId: string): Promise<WorkspaceCommentItem[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/comments`);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json) ? json : json.data || [];
  } catch {
    return [];
  }
}

export async function addProjectComment(
  projectId: string,
  payload: { content: string; sectionId?: string; parentId?: string }
): Promise<WorkspaceCommentItem> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/comments`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(`Failed to create comment (${res.status})`);
  }
  const json = await res.json();
  return json.data || json;
}

export async function resolveProjectComment(
  projectId: string,
  commentId: string
): Promise<WorkspaceCommentItem> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/comments/${commentId}/resolve`, {
    method: "PUT",
  });
  if (!res.ok) {
    throw new Error(`Failed to resolve comment (${res.status})`);
  }
  const json = await res.json();
  return json.data || json;
}

export async function getMyWorkspaceProjects(): Promise<any[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/projects`);
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json) ? json : json.data || [];
  } catch {
    return [];
  }
}

export async function createWorkspaceProject(payload: {
  title: string;
  description?: string;
  visibility?: "PUBLIC" | "LAB_ONLY" | "PRIVATE";
}): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to create workspace");
  return json.data || json;
}

export async function acceptWorkspaceInvitation(projectId: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/invitations/accept`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to accept invitation");
  return json.data || json;
}

export async function declineWorkspaceInvitation(projectId: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/invitations/decline`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to decline invitation");
  return json.data || json;
}

export async function inviteWorkspaceMember(
  projectId: string,
  payload: { userId?: string; email?: string; creditRole?: string }
): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/members`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Failed to invite collaborator (${res.status})`);
  return json.data || json;
}

export async function removeWorkspaceMember(projectId: string, memberUserId: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/members/${memberUserId}`, {
    method: "DELETE",
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Failed to revoke collaborator (${res.status})`);
  return json;
}

export async function linkWorkspaceDoi(projectId: string, doi: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/projects/${projectId}/link-doi`, {
    method: "POST",
    body: JSON.stringify({ doi }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || `Failed to link DOI (${res.status})`);
  return json.data || json;
}

export async function getMyNotifications(params?: {
  limit?: number;
  offset?: number;
  unreadOnly?: boolean;
  type?: string;
}): Promise<{ data: PersistentNotificationItem[]; total: number; unreadCount: number }> {
  const query = new URLSearchParams();
  if (params?.limit) query.set("limit", String(params.limit));
  if (params?.offset) query.set("offset", String(params.offset));
  if (params?.unreadOnly) query.set("unreadOnly", "true");
  if (params?.type) query.set("type", params.type);

  const res = await apiFetch(`${getApiV1Base()}/notifications?${query.toString()}`);
  if (!res.ok) return { data: [], total: 0, unreadCount: 0 };
  const json = await res.json();
  return {
    data: json.data || [],
    total: json.total ?? (json.data?.length || 0),
    unreadCount: json.unreadCount ?? 0,
  };
}

export async function getUnreadNotificationCount(): Promise<number> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/notifications/count`);
    if (!res.ok) return 0;
    const json = await res.json();
    return typeof json.count === "number" ? json.count : 0;
  } catch {
    return 0;
  }
}

export async function markNotificationRead(id: string): Promise<void> {
  const res = await apiFetch(`${getApiV1Base()}/notifications/${id}/read`, {
    method: "PUT",
  });
  if (!res.ok) throw new Error("Failed to mark notification read");
}

export async function markAllNotificationsRead(): Promise<void> {
  const res = await apiFetch(`${getApiV1Base()}/notifications/read-all`, {
    method: "PUT",
  });
  if (!res.ok) throw new Error("Failed to mark all notifications read");
}

export async function deleteNotificationItem(id: string): Promise<void> {
  const res = await apiFetch(`${getApiV1Base()}/notifications/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to dismiss notification");
}

// 8. Institutional Command Center, Proposals, Funding & Compliance APIs (Sprint 4)
export async function getInstitutionOverview(): Promise<any | null> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/institution/overview`);
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

export async function exportInstitutionReport(): Promise<any | null> {
  const res = await apiFetch(`${getApiV1Base()}/institution/export`);
  if (!res.ok) throw new Error("Failed to export institutional governance report");
  return res.json();
}

export async function getFundingAccounts(): Promise<any[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/funding/accounts`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function createFundingAccount(payload: {
  grantNumber: string;
  funderName: string;
  title: string;
  sanctionedAmount: number;
  currency?: string;
}): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/funding/accounts`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to register funding account");
  return json.data;
}

export async function getExpenseRequests(): Promise<any[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/funding/expenses`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function createExpenseRequest(payload: {
  fundingAccountId: string;
  title: string;
  vendorName?: string;
  invoiceRef?: string;
  amount: number;
}): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/funding/expenses`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to submit purchase request");
  return json.data;
}

export async function approveExpenseRequest(id: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/funding/expenses/${id}/approve`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to approve expense request");
  return json.data;
}

export async function rejectExpenseRequest(id: string, reason?: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/funding/expenses/${id}/reject`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify({ reason }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to reject expense request");
  return json.data;
}

export async function getComplianceProtocols(): Promise<any[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/compliance/protocols`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function submitComplianceProtocol(payload: {
  protocolNumber: string;
  title: string;
  boardName: string;
  committeeType?: "IRB" | "IAEC" | "BIOSAFETY" | "DMP" | "COI";
  riskCategory?: "Exempt" | "Expedited" | "Full Board Review";
}): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/compliance/protocols`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to submit compliance protocol");
  return json.data;
}

export async function reviewComplianceProtocol(
  id: string,
  payload: { status: string; reviewNotes?: string },
): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/compliance/protocols/${id}/review`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to review protocol");
  return json.data;
}

export async function getMilestones(projectId?: string): Promise<any[]> {
  try {
    const q = projectId ? `?projectId=${encodeURIComponent(projectId)}` : "";
    const res = await apiFetch(`${getApiV1Base()}/milestones${q}`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function createMilestone(payload: {
  projectId: string;
  title: string;
  deliverable?: string;
  dueDate?: string;
}): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/milestones`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to create milestone");
  return json.data;
}

export async function completeMilestone(id: string): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/milestones/${id}/complete`, {
    method: "PUT",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to complete milestone");
  return json.data;
}

export async function getProposals(): Promise<any[]> {
  try {
    const res = await apiFetch(`${getApiV1Base()}/proposals`);
    if (!res.ok) return [];
    const json = await res.json();
    return json.data || [];
  } catch {
    return [];
  }
}

export async function createProposal(payload: Record<string, any>): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/proposals`, {
    method: "POST",
    idempotencyKey: generateRequestId(),
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to create proposal");
  return json.data;
}

export async function updateProposal(id: string, payload: Record<string, any>): Promise<any> {
  const res = await apiFetch(`${getApiV1Base()}/proposals/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) {
    const err: any = new Error(json.message || "Failed to update proposal");
    err.status = res.status;
    throw err;
  }
  return json.data;
}

export interface PrivacyPreferencesPayload {
  userId?: string;
  profilePublic: boolean;
  showInstitution: boolean;
  showPublications: boolean;
  allowSearch: boolean;
  aiProcessingConsent: boolean;
  optionalAnalyticsConsent: boolean;
  updatedAt?: string;
}

export async function getPrivacyPreferences(): Promise<PrivacyPreferencesPayload> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/preferences`, { method: "GET" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to load privacy preferences");
  return json.data;
}

export async function updatePrivacyPreferences(
  patch: Partial<PrivacyPreferencesPayload> & { noticeVersion?: string; sourceInterface?: string },
): Promise<PrivacyPreferencesPayload> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/preferences`, {
    method: "PUT",
    body: JSON.stringify(patch),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to update privacy preferences");
  return json.data;
}

export async function recordPrivacyConsent(payload: {
  purpose: "ESSENTIAL_AUTH" | "OPTIONAL_ANALYTICS" | "AI_RESEARCH_ASSISTANT" | "EMAIL_NOTIFICATIONS";
  action: "GRANTED" | "WITHDRAWN";
  noticeVersion: string;
  noticeLanguage?: string;
  sourceInterface?: string;
}): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/consents`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to record consent decision");
  return json.data;
}

export async function exportPersonalPrivacyArchive(): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/export`, { method: "GET" });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to generate personal data export");
  return json.data;
}

export async function executeAccountErasure(confirmationText: string, reason?: string): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/erasure`, {
    method: "POST",
    body: JSON.stringify({ confirmationText, reason }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to execute account erasure");
  return json;
}

export async function submitPrivacyRequest(payload: {
  requestType: "ACCESS" | "CORRECTION" | "ERASURE" | "EXPORT" | "WITHDRAWAL" | "GRIEVANCE";
  details?: string;
}): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/privacy/requests`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to submit privacy request");
  return json.data;
}

// =========================================================================
// Product Analytics & Application Observability
// =========================================================================

export function hasOptionalAnalyticsConsent(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem("cambium-cookie-consent");
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return parsed?.level === "all" || parsed?.optionalAnalytics === true;
  } catch {
    return false;
  }
}

export function sanitizeClientErrorPayload(input: {
  route: string;
  errorName?: string;
  errorDigest?: string;
  message?: string;
}) {
  const cleanMessage = (input.message || "Unexpected rendering exception")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .slice(0, 240);
  return {
    route: (input.route || "/unknown").split("?")[0].slice(0, 120),
    errorName: (input.errorName || "RenderError").slice(0, 80),
    ...(input.errorDigest ? { errorDigest: input.errorDigest.slice(0, 64) } : {}),
    message: cleanMessage,
  };
}

export async function reportClientError(input: {
  route: string;
  errorName?: string;
  errorDigest?: string;
  message?: string;
}): Promise<void> {
  try {
    const payload = sanitizeClientErrorPayload(input);
    const endpoint = `${resolveApiV1Base()}/observability/client-errors`;
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Non-blocking error telemetry must never cascade
  }
}

export async function trackOptionalClientEvent(input: {
  eventName: string;
  workspaceId?: string;
  properties?: Record<string, unknown>;
  idempotencyKey?: string;
}): Promise<{ dispatched: boolean }> {
  if (!hasOptionalAnalyticsConsent()) {
    return { dispatched: false };
  }
  try {
    const res = await apiFetch(`${resolveApiV1Base()}/analytics/client-events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-cambium-analytics-consent": "granted",
      },
      body: JSON.stringify(input),
    });
    return { dispatched: res.ok };
  } catch {
    return { dispatched: false };
  }
}

export async function getProductAnalyticsDashboard(windowDays = 30) {
  const res = await apiFetch(`${resolveApiV1Base()}/analytics/dashboards/product?windowDays=${windowDays}`);
  if (!res.ok) throw new Error(`Product analytics HTTP ${res.status}`);
  return res.json();
}

export async function getEngineeringHealthDashboard() {
  const res = await apiFetch(`${resolveApiV1Base()}/analytics/dashboards/engineering`);
  if (!res.ok) throw new Error(`Engineering telemetry HTTP ${res.status}`);
  return res.json();
}

export async function getAiObservabilityDashboard(windowHours = 24) {
  const res = await apiFetch(`${resolveApiV1Base()}/analytics/dashboards/ai?windowHours=${windowHours}`);
  if (!res.ok) throw new Error(`AI observability HTTP ${res.status}`);
  return res.json();
}

export async function getInstitutionUsageDashboard(windowDays = 30) {
  const res = await apiFetch(`${resolveApiV1Base()}/analytics/dashboards/institution?windowDays=${windowDays}`);
  if (!res.ok) throw new Error(`Institution telemetry HTTP ${res.status}`);
  return res.json();
}

// ====================================================================
// Saved Searches (EW-304)
// ====================================================================

export interface SavedSearchItem {
  id: string;
  userId?: string;
  name: string;
  query: string;
  filters?: Record<string, any> | null;
  alertFrequency?: "NONE" | "DAILY" | "WEEKLY";
  createdAt?: string;
  updatedAt?: string;
}

export async function getSavedSearches(): Promise<SavedSearchItem[]> {
  const res = await apiFetch(`${resolveApiV1Base()}/bookmarks/saved-searches`);
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(json, `Failed to load saved searches (HTTP ${res.status})`));
  }
  const json = await res.json();
  return Array.isArray(json?.data) ? json.data : Array.isArray(json) ? json : [];
}

export async function createSavedSearch(payload: {
  name: string;
  query: string;
  filters?: Record<string, any>;
  alertFrequency?: "NONE" | "DAILY" | "WEEKLY";
}): Promise<SavedSearchItem> {
  const res = await apiFetch(`${resolveApiV1Base()}/bookmarks/saved-searches`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Failed to save search (HTTP ${res.status})`));
  }
  return json?.data ?? json;
}

export async function deleteSavedSearch(id: string): Promise<void> {
  const res = await apiFetch(`${resolveApiV1Base()}/bookmarks/saved-searches/${id}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    throw new Error(extractApiErrorMessage(json, `Failed to delete saved search (HTTP ${res.status})`));
  }
}

// ====================================================================
// Community Moderation Reports (EW-304)
// ====================================================================

export type CommunityReportReason =
  | "MISINFORMATION"
  | "PLAGIARISM"
  | "HARASSMENT"
  | "SPAM"
  | "FABRICATED_CITATION"
  | "OTHER";

export type CommunityReportStatus =
  | "OPEN"
  | "QUARANTINED"
  | "DISMISSED"
  | "APPEALED"
  | "RESTORED";

export interface CommunityReportItem {
  id: string;
  postId: string;
  reporterId: string;
  reason: CommunityReportReason;
  details?: string | null;
  status: CommunityReportStatus;
  resolutionNote?: string | null;
  createdAt?: string;
  post?: { id: string; title?: string; moderationStatus?: string } | null;
  reporter?: { id?: string; username?: string; fullName?: string } | null;
}

export async function reportCommunityPost(
  postId: string,
  payload: { reason: CommunityReportReason; details?: string }
): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/community/posts/${postId}/reports`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Failed to submit report (HTTP ${res.status})`));
  }
  return json;
}

export async function getCommunityReports(status?: CommunityReportStatus): Promise<CommunityReportItem[]> {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  const res = await apiFetch(`${resolveApiV1Base()}/community/reports${query}`);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Failed to load moderation reports (HTTP ${res.status})`));
  }
  return Array.isArray(json?.data) ? json.data : [];
}

export async function resolveCommunityReport(
  reportId: string,
  payload: { decision: "QUARANTINE" | "DISMISS" | "RESTORE"; resolutionNote?: string }
): Promise<any> {
  const res = await apiFetch(`${resolveApiV1Base()}/community/reports/${reportId}/resolve`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(extractApiErrorMessage(json, `Failed to resolve report (HTTP ${res.status})`));
  }
  return json;
}
