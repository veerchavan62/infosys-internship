import { User, Site, Inspection, Violation, DashboardSummary, SafetySettings, ReportItem, DatasetMeta, DatasetListResponse, SafetyDocument, SafetyDocumentDetail, DocumentChunk, DocumentSearchResult, VisionPolicyAnalysisResult, ModelAuditInfo, KnowledgeChatResponse, WorkflowAskResponse } from '../types';

const API_BASE = '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('safevision_token');
}

export function setAuthToken(token: string): void {
  localStorage.setItem('safevision_token', token);
}

export function removeAuthToken(): void {
  localStorage.removeItem('safevision_token');
}

export function authHeader(): HeadersInit {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    if (res.status === 401) {
      removeAuthToken();
      window.dispatchEvent(new Event('auth:unauthorized'));
    }
    const errData = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(errData.detail || 'An error occurred during request execution');
  }
  return res.json();
}

export function triggerFileDownload(blobOrUrl: Blob | string, filename: string): void {
  const isBlob = blobOrUrl instanceof Blob;
  const url = isBlob ? window.URL.createObjectURL(blobOrUrl) : blobOrUrl;
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.setAttribute('download', filename);
  a.download = filename;
  if (!isBlob) {
    a.target = '_self';
  }
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) {
      document.body.removeChild(a);
    }
    if (isBlob) {
      window.URL.revokeObjectURL(url);
    }
  }, 2000);
}

export const api = {
  // Auth
  async login(email: string, password: string): Promise<{ access_token: string; user: User }> {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return handleResponse(res);
  },

  async getMe(): Promise<User> {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  // Inspections
  async listInspections(params?: { site_id?: number; status_filter?: string; media_type?: string; search?: string; limit?: number; skip?: number }): Promise<Inspection[]> {
    const q = new URLSearchParams();
    if (params?.site_id) q.set('site_id', params.site_id.toString());
    if (params?.status_filter) q.set('status_filter', params.status_filter);
    if (params?.media_type) q.set('media_type', params.media_type);
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', params.limit.toString());
    if (params?.skip) q.set('skip', params.skip.toString());

    const res = await fetch(`${API_BASE}/inspections?${q.toString()}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async getInspection(id: number): Promise<Inspection> {
    const res = await fetch(`${API_BASE}/inspections/${id}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async uploadInspection(formData: FormData): Promise<Inspection> {
    const token = getAuthToken();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE}/inspections/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return handleResponse(res);
  },

  async verifyInspection(id: number, data: { status?: string; notes?: string }): Promise<Inspection> {
    const res = await fetch(`${API_BASE}/inspections/${id}/verify`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  getInspectionPdfUrl(id: number, inline: boolean = false): string {
    const token = getAuthToken();
    const q = new URLSearchParams();
    if (inline) q.set('disposition', 'inline');
    if (token) q.set('token', token);
    const qs = q.toString();
    return `${API_BASE}/inspections/${id}/report/pdf${qs ? `?${qs}` : ''}`;
  },

  getInspectionsCsvUrl(siteId?: number): string {
    const token = getAuthToken();
    const q = new URLSearchParams();
    if (siteId) q.set('site_id', siteId.toString());
    if (token) q.set('token', token);
    const qs = q.toString();
    return `${API_BASE}/inspections/export/csv${qs ? `?${qs}` : ''}`;
  },

  async downloadInspectionPdf(id: number): Promise<void> {
    const filename = `SafeVision_Inspection_Report_${String(id).padStart(6, '0')}.pdf`;
    const directUrl = api.getInspectionPdfUrl(id, false);
    try {
      const res = await fetch(directUrl, { headers: authHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, filename);
    } catch (err) {
      console.warn('Blob PDF download fallback to direct attachment link:', err);
      triggerFileDownload(directUrl, filename);
    }
  },

  async downloadInspectionsCsv(siteId?: number): Promise<void> {
    const filename = `SafeVision_Inspections_Export_${new Date().toISOString().slice(0, 10)}.csv`;
    const directUrl = api.getInspectionsCsvUrl(siteId);
    try {
      const res = await fetch(directUrl, { headers: authHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, filename);
    } catch (err) {
      console.warn('Blob CSV download fallback to direct attachment link:', err);
      triggerFileDownload(directUrl, filename);
    }
  },

  async downloadSummaryPdf(siteId?: number, days: number = 30): Promise<void> {
    const filename = `SafeVision_Executive_Safety_Audit_${new Date().toISOString().slice(0, 10)}.pdf`;
    const directUrl = api.getSummaryPdfUrl(siteId, days, false);
    try {
      const res = await fetch(directUrl, { headers: authHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, filename);
    } catch (err) {
      console.warn('Blob summary PDF fallback to direct attachment link:', err);
      triggerFileDownload(directUrl, filename);
    }
  },

  async downloadDirectFile(fileUrl: string, defaultFilename: string): Promise<void> {
    const token = getAuthToken();
    const hasQuery = fileUrl.includes('?');
    const directUrl = token ? `${fileUrl}${hasQuery ? '&' : '?'}token=${token}` : fileUrl;
    try {
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const res = await fetch(fileUrl, { headers });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, defaultFilename);
    } catch (err) {
      console.warn('Direct file download fallback:', err);
      triggerFileDownload(directUrl, defaultFilename);
    }
  },

  async openPdfInNewTab(url: string): Promise<void> {
    const token = getAuthToken();
    const hasQuery = url.includes('?');
    const directUrl = token && !url.includes('token=') ? `${url}${hasQuery ? '&' : '?'}token=${token}` : url;
    try {
      const res = await fetch(url, { headers: authHeader() });
      if (!res.ok) throw new Error('Failed to load PDF');
      const blob = await res.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      window.open(blobUrl, '_blank');
      setTimeout(() => window.URL.revokeObjectURL(blobUrl), 300000);
    } catch (err) {
      console.warn('Fallback opening PDF directly in new tab:', err);
      window.open(directUrl, '_blank');
    }
  },

  // Violations
  async listViolations(params?: { site_id?: number; violation_type?: string; severity?: string; status_filter?: string; search?: string; limit?: number; skip?: number }): Promise<Violation[]> {
    const q = new URLSearchParams();
    if (params?.site_id) q.set('site_id', params.site_id.toString());
    if (params?.violation_type) q.set('violation_type', params.violation_type);
    if (params?.severity) q.set('severity', params.severity);
    if (params?.status_filter) q.set('status_filter', params.status_filter);
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', params.limit.toString());
    if (params?.skip) q.set('skip', params.skip.toString());

    const res = await fetch(`${API_BASE}/violations?${q.toString()}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async updateViolation(id: number, data: { status?: string; review_notes?: string; severity?: string }): Promise<Violation> {
    const res = await fetch(`${API_BASE}/violations/${id}`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getInspectionPolicies(inspectionId: number): Promise<any> {
    const res = await fetch(`${API_BASE}/inspections/${inspectionId}/policies`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async retrieveViolationPolicy(violationId: number): Promise<any> {
    const res = await fetch(`${API_BASE}/violations/${violationId}/retrieve-policy`, {
      method: 'POST',
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  // Analytics
  async getDashboardSummary(params?: {
    site_id?: number;
    days?: number;
    category?: string;
    risk?: string;
    status?: string;
  } | number): Promise<DashboardSummary> {
    const q = new URLSearchParams();
    if (typeof params === 'number') {
      q.set('site_id', params.toString());
    } else if (params) {
      if (params.site_id) q.set('site_id', params.site_id.toString());
      if (params.days) q.set('days', params.days.toString());
      if (params.category) q.set('violation_category', params.category);
      if (params.risk) q.set('risk_level', params.risk);
      if (params.status) q.set('status_filter', params.status);
    }
    const qs = q.toString();
    const url = `${API_BASE}/analytics/summary${qs ? `?${qs}` : ''}`;
    const res = await fetch(url, { headers: authHeader() });
    return handleResponse(res);
  },

  async getComplianceAnalytics(params?: {
    site_id?: number;
    days?: number;
    media_type?: string;
    status_filter?: string;
    violation_category?: string;
    risk_level?: string;
  }): Promise<any> {
    const q = new URLSearchParams();
    if (params?.site_id) q.set('site_id', params.site_id.toString());
    if (params?.days) q.set('days', params.days.toString());
    if (params?.media_type) q.set('media_type', params.media_type);
    if (params?.status_filter) q.set('status_filter', params.status_filter);
    if (params?.violation_category) q.set('violation_category', params.violation_category);
    if (params?.risk_level) q.set('risk_level', params.risk_level);

    const res = await fetch(`${API_BASE}/analytics/compliance?${q.toString()}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async getAnalyticsDrilldown(metric: string, siteId?: number, days?: number): Promise<any> {
    const q = new URLSearchParams({ metric });
    if (siteId) q.set('site_id', siteId.toString());
    if (days) q.set('days', days.toString());
    const res = await fetch(`${API_BASE}/analytics/drilldown?${q.toString()}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async getAiAnalyticalInsights(siteId?: number, days: number = 30): Promise<any> {
    const q = new URLSearchParams({ days: days.toString() });
    if (siteId) q.set('site_id', siteId.toString());
    const res = await fetch(`${API_BASE}/analytics/ai-insights?${q.toString()}`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  // Reports
  async listReports(): Promise<ReportItem[]> {
    const res = await fetch(`${API_BASE}/reports`, { headers: authHeader() });
    return handleResponse(res);
  },

  async getReportTypes(): Promise<Record<string, { title: string; description: string }>> {
    const res = await fetch(`${API_BASE}/reports/types`, { headers: authHeader() });
    return handleResponse(res);
  },

  async previewReport(reportType: string, siteId?: number, days: number = 30): Promise<any> {
    const res = await fetch(`${API_BASE}/reports/preview`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ report_type: reportType, site_id: siteId, days }),
    });
    return handleResponse(res);
  },

  getReportPdfUrl(reportType: string, siteId?: number, days: number = 30, inline: boolean = false): string {
    const q = new URLSearchParams({ report_type: reportType, days: days.toString() });
    if (siteId) q.set('site_id', siteId.toString());
    if (inline) q.set('disposition', 'inline');
    const token = getAuthToken();
    if (token) q.set('token', token);
    return `${API_BASE}/reports/generate/pdf?${q.toString()}`;
  },

  getReportCsvUrl(reportType: string, siteId?: number, days: number = 30): string {
    const q = new URLSearchParams({ report_type: reportType, days: days.toString() });
    if (siteId) q.set('site_id', siteId.toString());
    const token = getAuthToken();
    if (token) q.set('token', token);
    return `${API_BASE}/reports/export/csv?${q.toString()}`;
  },

  getSummaryPdfUrl(siteId?: number, days: number = 30, inline: boolean = false): string {
    return api.getReportPdfUrl('monthly_performance', siteId, days, inline);
  },

  async downloadReportPdf(reportType: string, siteId?: number, days: number = 30): Promise<void> {
    const filename = `SafeVision_${reportType}_${new Date().toISOString().slice(0, 10)}.pdf`;
    const directUrl = api.getReportPdfUrl(reportType, siteId, days, false);
    try {
      const res = await fetch(directUrl, { headers: authHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, filename);
    } catch (err) {
      triggerFileDownload(directUrl, filename);
    }
  },

  async downloadReportCsv(reportType: string, siteId?: number, days: number = 30): Promise<void> {
    const filename = `SafeVision_${reportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    const directUrl = api.getReportCsvUrl(reportType, siteId, days);
    try {
      const res = await fetch(directUrl, { headers: authHeader() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      triggerFileDownload(blob, filename);
    } catch (err) {
      triggerFileDownload(directUrl, filename);
    }
  },

  // Users & Sites
  async listUsers(): Promise<User[]> {
    const res = await fetch(`${API_BASE}/users`, { headers: authHeader() });
    return handleResponse(res);
  },

  async createUser(data: { email: string; full_name: string; password: string; role: string; assigned_site_id?: number | null }): Promise<User> {
    const res = await fetch(`${API_BASE}/users`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateUser(id: number, data: Partial<User> & { password?: string }): Promise<User> {
    const res = await fetch(`${API_BASE}/users/${id}`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteUser(id: number): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/users/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async listSites(): Promise<Site[]> {
    const res = await fetch(`${API_BASE}/users/sites/all`, { headers: authHeader() });
    return handleResponse(res);
  },

  async createSite(data: { name: string; location: string; description?: string }): Promise<Site> {
    const res = await fetch(`${API_BASE}/users/sites/create`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Settings
  async getSettings(): Promise<SafetySettings> {
    const res = await fetch(`${API_BASE}/settings`, { headers: authHeader() });
    return handleResponse(res);
  },

  async updateSettings(data: Partial<SafetySettings>): Promise<SafetySettings> {
    const res = await fetch(`${API_BASE}/settings`, {
      method: 'PATCH',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Construction PPE Dataset (construction-ppe.ndjson)
  async getDatasetMeta(): Promise<DatasetMeta> {
    const res = await fetch(`${API_BASE}/dataset/meta`, { headers: authHeader() });
    return handleResponse(res);
  },

  async listDatasetImages(params?: {
    category?: string;
    split?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<DatasetListResponse> {
    const q = new URLSearchParams();
    if (params?.category) q.set('category', params.category);
    if (params?.split) q.set('split', params.split);
    if (params?.search) q.set('search', params.search);
    if (params?.limit) q.set('limit', params.limit.toString());
    if (params?.offset) q.set('offset', params.offset.toString());
    const res = await fetch(`${API_BASE}/dataset/images?${q.toString()}`, { headers: authHeader() });
    return handleResponse(res);
  },

  async inspectDatasetImage(data: { filename: string; site_id: number; notes?: string }): Promise<Inspection> {
    const res = await fetch(`${API_BASE}/dataset/inspect`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  getDatasetImageUrl(filename: string): string {
    return `${API_BASE}/dataset/image/${filename}`;
  },

  // Document OCR Chunking & AI Semantic Search
  async listDocuments(): Promise<SafetyDocument[]> {
    const res = await fetch(`${API_BASE}/documents`, { headers: authHeader() });
    return handleResponse(res);
  },

  async getDocument(id: number): Promise<SafetyDocumentDetail> {
    const res = await fetch(`${API_BASE}/documents/${id}`, { headers: authHeader() });
    return handleResponse(res);
  },

  async getDocumentChunks(id: number): Promise<DocumentChunk[]> {
    const res = await fetch(`${API_BASE}/documents/${id}/chunks`, { headers: authHeader() });
    return handleResponse(res);
  },

  async uploadDocument(formData: FormData): Promise<SafetyDocumentDetail> {
    const token = getAuthToken();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return handleResponse(res);
  },

  async deleteDocument(id: number): Promise<{ message: string }> {
    const res = await fetch(`${API_BASE}/documents/${id}`, {
      method: 'DELETE',
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async searchDocument(id: number, query: string, top_k = 5): Promise<DocumentSearchResult> {
    const res = await fetch(`${API_BASE}/documents/${id}/search`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k }),
    });
    return handleResponse(res);
  },

  async searchAllDocuments(query: string, top_k = 6): Promise<DocumentSearchResult> {
    const res = await fetch(`${API_BASE}/documents/search-all`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, top_k }),
    });
    return handleResponse(res);
  },

  async seedSampleDocument(): Promise<SafetyDocumentDetail> {
    const res = await fetch(`${API_BASE}/documents/seed-sample`, {
      method: 'POST',
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  // Vision Policy Analysis & RAG Chatbot
  async analyzeVisionPolicy(formData: FormData): Promise<VisionPolicyAnalysisResult> {
    const token = getAuthToken();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
    const res = await fetch(`${API_BASE}/vision-policy/analyze`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return handleResponse(res);
  },

  async chatVisionPolicyAssistant(data: {
    question: string;
    analysis_context: Record<string, any>;
    messages?: Array<{ role: string; content: string }>;
  }): Promise<{
    answer: string;
    citations: Array<{ document_title: string; page_number: number; section_title: string; snippet: string }>;
    is_company_policy: boolean;
    suggested_followups: string[];
  }> {
    const res = await fetch(`${API_BASE}/vision-policy/chat`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getModelAudit(): Promise<ModelAuditInfo> {
    const res = await fetch(`${API_BASE}/vision-policy/model-audit`, { headers: authHeader() });
    return handleResponse(res);
  },

  // AI Safety Knowledge Assistant
  async getSuggestedQuestions(): Promise<Record<string, string[]>> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/suggested-questions`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async getKnowledgeStats(): Promise<{ ready_documents: number; sqlite_chunks: number; chromadb: any }> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/stats`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async askKnowledgeAssistant(data: {
    question: string;
    conversation_history?: Array<{ role: string; content: string }>;
    document_id?: number;
    top_k?: number;
    api_key?: string;
  }): Promise<KnowledgeChatResponse> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/chat`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getGeminiLlmStatus(): Promise<any> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/llm-status`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },

  async configureGeminiKey(apiKey: string): Promise<any> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/configure-key`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey }),
    });
    return handleResponse(res);
  },

  async testGeminiKey(apiKey: string): Promise<{ is_valid: boolean; message: string }> {
    const res = await fetch(`${API_BASE}/knowledge-assistant/test-key`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey }),
    });
    return handleResponse(res);
  },

  // LangGraph Agentic Workflow
  async askWorkflow(data: {
    question: string;
    conversation_history?: Array<{ role: string; content: string }>;
    document_id?: number;
    site_id?: number;
    top_k?: number;
  }): Promise<WorkflowAskResponse> {
    const res = await fetch(`${API_BASE}/workflow/ask`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getWorkflowGraph(): Promise<any> {
    const res = await fetch(`${API_BASE}/workflow/graph`, {
      headers: authHeader(),
    });
    return handleResponse(res);
  },
};
