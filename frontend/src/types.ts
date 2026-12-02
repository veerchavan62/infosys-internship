export interface User {
  id: number;
  email: string;
  full_name: string;
  role: 'admin' | 'supervisor';
  assigned_site_id?: number | null;
  is_active: boolean;
  created_at: string;
}

export interface Site {
  id: number;
  name: string;
  location: string;
  description?: string;
  created_at: string;
}

export interface Detection {
  id: number;
  frame_number: number;
  frame_timestamp: number;
  class_name: string;
  confidence: number;
  bbox_x1: number;
  bbox_y1: number;
  bbox_x2: number;
  bbox_y2: number;
  worker_id?: number | null;
}

export interface SafetyPolicyMetadata {
  violation_type?: string;
  standard_code: string;
  policy_title: string;
  matched_rule: string;
  compliance_requirements?: string;
  recommended_corrective_action: string;
  source_document_title?: string;
  source_document_id?: number;
  page_number?: number;
  section_title?: string;
  matched_passage?: string;
  confidence_score?: number;
  retrieval_method?: string;
}

export interface Violation {
  id: number;
  inspection_id: number;
  site_id: number;
  site_name?: string;
  worker_label: string;
  violation_type: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  status: 'Open' | 'Under Review' | 'Resolved';
  review_notes?: string;
  policy_metadata?: SafetyPolicyMetadata;
  assigned_to_id?: number;
  created_at: string;
  resolved_at?: string;
}

export interface Inspection {
  id: number;
  uploader_id: number;
  uploader_name?: string;
  site_id: number;
  site_name?: string;
  media_type: 'image' | 'video';
  original_filename: string;
  original_file_path: string;
  annotated_file_path?: string;
  thumbnail_path?: string;
  upload_timestamp: string;
  status: 'PASS' | 'FAIL' | 'REVIEW';
  safety_score: number;
  workers_detected: number;
  compliant_workers: number;
  violators_count: number;
  helmet_compliance: number;
  vest_compliance: number;
  boots_compliance: number;
  processing_status: string;
  human_verified: boolean;
  verified_by_id?: number;
  verified_at?: string;
  notes?: string;
  duration_seconds?: number;
  total_frames?: number;
  processed_frames?: number;
  violations_count?: number;
  detections?: Detection[];
  violations?: Violation[];
}

export interface DashboardSummary {
  total_inspections: number;
  total_images_analyzed: number;
  total_videos_analyzed: number;
  total_workers_detected: number;
  compliant_workers?: number;
  non_compliant_workers?: number;
  overall_compliance_percentage: number;
  pass_count: number;
  fail_count: number;
  review_count: number;
  total_violations: number;
  high_risk_violations?: number;
  pending_corrective_actions?: number;
  resolved_violations?: number;
  overdue_actions?: number;
  average_safety_score: number;
  open_violations_count: number;
  has_historical_trends?: boolean;
  inspections_trend_pct?: number | null;
  violations_trend_pct?: number | null;
  resolved_trend_pct?: number | null;
  compliance_trend_pct?: number | null;
}

export interface SafetySettings {
  id: number;
  pass_threshold: number;
  helmet_weight: number;
  vest_weight: number;
  boots_weight: number;
  critical_fail_on_missing_helmet: boolean;
  critical_fail_on_missing_vest: boolean;
  critical_fail_on_missing_boots: boolean;
  confidence_threshold: number;
  video_sample_fps: number;
  updated_at: string;
}

export interface ReportItem {
  id: number;
  report_type: string;
  file_path: string;
  format: string;
  title: string;
  created_by_id: number;
  created_at: string;
  report_metadata?: any;
}

export interface DatasetImage {
  file: string;
  url: string;
  local_url: string;
  width: number;
  height: number;
  split: string;
  worker_count: number;
  tags: string[];
  primary_label: string;
  status_prediction: 'PASS' | 'FAIL' | 'REVIEW';
  is_compliant: boolean;
  has_no_helmet: boolean;
  has_no_boots: boolean;
  has_no_gloves: boolean;
  boxes_count: number;
}

export interface DatasetMeta {
  name: string;
  task: string;
  description: string;
  total_images: number;
  splits: Record<string, number>;
  category_counts: Record<string, number>;
  class_names: Record<string, string>;
}

export interface DatasetListResponse {
  total: number;
  limit: number;
  offset: number;
  items: DatasetImage[];
  has_more: boolean;
}

export interface DocumentChunk {
  id: number;
  document_id: number;
  chunk_index: number;
  page_number: number;
  content: string;
  section_title?: string;
  token_count: number;
  char_start: number;
  char_end: number;
  similarity_score?: number;
  highlight?: string;
}

export interface DocumentErrorItem {
  severity: 'error' | 'warning' | 'info';
  category: string;
  message: string;
  page?: number;
}

export interface SafetyDocument {
  id: number;
  title: string;
  filename: string;
  file_path: string;
  file_size: number;
  file_type: string;
  total_pages: number;
  chunk_count: number;
  ocr_engine_used: string;
  status: 'PROCESSING' | 'READY' | 'FAILED';
  document_type?: string;
  keywords?: string[];
  detected_errors?: DocumentErrorItem[];
  summary?: string;
  metadata_info?: Record<string, any>;
  uploaded_at: string;
  uploader_id?: number;
}

export interface SafetyDocumentDetail extends SafetyDocument {
  chunks: DocumentChunk[];
}

export interface AISearchCitation {
  page_number: number;
  section_title?: string;
  snippet: string;
  score: number;
}

export interface AISearchAnswer {
  summary: string;
  detailed_explanation?: string;
  key_points: string[];
  confidence_score: number;
  citations: AISearchCitation[];
  actionable_directive?: string;
  matched_keywords?: string[];
  query_type?: string;
}

export interface DocumentSearchResult {
  query: string;
  total_chunks_matched: number;
  matched_chunks: DocumentChunk[];
  ai_answer: AISearchAnswer;
}

export interface VisionPolicyMatch {
  policy_matched: boolean;
  policy_name: string;
  policy_id?: string | null;
  section_number: string;
  source_document: string;
  source_document_id?: number | null;
  page_number?: number | null;
  supporting_excerpt: string;
  matched_rule?: string | null;
  explanation: string;
  recommended_corrective_action: string;
  is_company_policy: boolean;
  similarity_score?: number;
}

export interface VisionPolicyViolation {
  id: number;
  violation_id: string;
  violation_type: string;
  title: string;
  worker_label: string;
  worker_id: number;
  worker_bbox: [number, number, number, number];
  confidence: number;
  evidence: string;
  hazard_type: string;
  risk_level: 'Low' | 'Medium' | 'High';
  analysis_status: 'Potential Violation' | 'Confirmed by Policy' | 'Unable to Verify';
  policy: VisionPolicyMatch;
}

export interface ModelAuditInfo {
  model_architecture: string;
  weights_file: string;
  model_type: string;
  num_classes: number;
  classes: string[];
  input_resolution: string;
  worker_conf_threshold: number;
  ppe_conf_threshold: number;
  nms_iou_threshold: number;
  is_custom_ppe_model: boolean;
}

export interface VisionPolicyWorker {
  worker_id: number;
  worker_label: string;
  bbox: [number, number, number, number];
  confidence: number;
  ppe_state: Record<string, {
    detected: boolean | null;
    confidence: number;
    is_required: boolean;
    status: string;
    evidence: string;
  }>;
  sub_boxes?: Array<{
    class_name: string;
    confidence: number;
    type: 'pass' | 'fail' | 'equipment';
    box: [number, number, number, number];
  }>;
  associated_ppe?: Array<{
    class_name: string;
    confidence: number;
    assoc_conf?: number;
    box: [number, number, number, number];
  }>;
}

export interface VisionPolicyAnalysisResult {
  analysis_id: string;
  filename: string;
  original_image_url: string;
  annotated_image_url: string;
  thumbnail_url: string;
  timestamp: string;
  task_context: string;
  required_ppe: string[];
  safety_score: number;
  status: 'PASS' | 'FAIL' | 'REVIEW';
  total_workers: number;
  compliant_workers: number;
  violators_count: number;
  helmet_compliance?: number;
  vest_compliance?: number;
  boots_compliance?: number;
  workers: VisionPolicyWorker[];
  raw_detections: any[];
  violations: VisionPolicyViolation[];
  suggested_questions: string[];
  model_audit?: ModelAuditInfo;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  citations?: Array<{
    document_title: string;
    page_number: number;
    section_title: string;
    snippet: string;
    score?: number;
  }>;
  is_company_policy?: boolean;
  suggested_followups?: string[];
}

export interface KnowledgeCitation {
  document_id: number;
  document_title: string;
  category: string;
  page_number: number;
  section_title: string;
  chunk_index: number;
  supporting_excerpt: string;
  confidence_score: number;
  retrieval_method: string;
  file_url?: string;
}

export interface KnowledgeChatResponse {
  answer: string;
  relevant_policy?: string;
  document_reference?: string;
  page_reference?: number;
  supporting_excerpt?: string;
  citations: KnowledgeCitation[];
  suggested_followups: string[];
  has_relevant_documents: boolean;
  llm_provider?: string;
  intent?: string;
  show_citations?: boolean;
}

export interface GeminiLlmStatus {
  has_key: boolean;
  masked_key?: string | null;
  model: string;
  provider: string;
  is_active: boolean;
  supported_models: string[];
}

export interface ReportPreviewData {
  report_type: string;
  report_title: string;
  description: string;
  reporting_period: string;
  site_name: string;
  generated_by: string;
  generated_at: string;
  kpis: {
    total_inspections: number;
    total_workers_detected: number;
    total_violations: number;
    compliance_percentage: number;
    average_safety_score: number;
    pass_count: number;
    fail_count: number;
    pass_rate: number;
    high_risk_violations: number;
    open_violations: number;
    under_review_violations?: number;
    pending_violations?: number;
    resolved_violations: number;
    resolution_rate: number;
    helmet_compliance: number;
    vest_compliance: number;
    boots_compliance: number;
  };
  observations?: string[];
  safety_risks?: string[];
  violation_categories: Array<{ category: string; count: number; percentage: number }>;
  risk_classifications: Array<{ risk_level: string; count: number; description: string }>;
  inspections_sample: Array<{
    id: number;
    date: string;
    filename: string;
    score: number;
    status: string;
    workers: number;
    helmet: number;
    vest: number;
    boots: number;
  }>;
  violations_sample: Array<{
    id: number;
    worker: string;
    type: string;
    severity: string;
    status: string;
    notes: string;
    date: string;
  }>;
  relevant_policies: Array<{ standard: string; title: string; requirement: string }>;
  recommendations: string[];
}

export interface AiAnalyticalInsights {
  has_data: boolean;
  message?: string;
  frequent_violations: Array<{ category: string; count: number; percentage: number }>;
  top_violation: { category: string; percentage: number; count: number };
  lowest_compliance_zone?: { site_name: string; score: number; ins_count: number };
  compliance_trajectory: {
    status: 'improving' | 'declining' | 'stable';
    score_delta: number;
    first_half_avg: number;
    second_half_avg: number;
  };
  resolution_rate: number;
  critical_unresolved_count: number;
  critical_unresolved_sample: Array<{
    id: number;
    worker_label: string;
    violation_type: string;
    severity: string;
    created_at: string;
  }>;
  narrative_summary: string;
}

export interface AnalyticsDrilldownResult {
  return_type: 'inspections' | 'violations';
  count: number;
  metric: string;
  records: any[];
}

export interface WorkflowVisualFinding {
  record_type: 'inspection' | 'violation';
  id: number;
  inspection_id?: number;
  site_name: string;
  media_type?: string;
  filename?: string;
  worker_label?: string;
  violation_type?: string;
  severity?: string;
  status: string;
  safety_score?: number;
  workers_detected?: number;
  confidence?: number;
  notes?: string;
  timestamp: string;
}

export interface WorkflowAskResponse {
  answer: string;
  intent: 'general' | 'visual' | 'document' | 'both' | string;
  sub_intent?: string;
  keywords: string[];
  entities: Record<string, any>;
  visual_findings: WorkflowVisualFinding[];
  visual_summary: Record<string, any>;
  citations: KnowledgeCitation[];
  retrieved_documents: string[];
  page_references: number[];
  validation_status: 'VALID' | 'REGENERATED' | 'INSUFFICIENT_INFO' | 'DIRECT_CHAT' | string;
  validation_notes: string;
  execution_trace: string[];
  llm_provider: string;
  suggested_followups: string[];
}



