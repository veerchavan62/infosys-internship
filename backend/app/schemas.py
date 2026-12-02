from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, EmailStr

# Auth Schemas
class Token(BaseModel):
    access_token: str
    token_type: str
    user: "UserRead"

class TokenData(BaseModel):
    email: Optional[str] = None
    role: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserCreate(BaseModel):
    email: EmailStr
    full_name: str
    password: str
    role: str = "supervisor"
    assigned_site_id: Optional[int] = None

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = None
    assigned_site_id: Optional[int] = None
    is_active: Optional[bool] = None
    password: Optional[str] = None

class UserRead(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    assigned_site_id: Optional[int] = None
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

# Site Schemas
class SiteCreate(BaseModel):
    name: str
    location: str
    description: Optional[str] = None

class SiteRead(BaseModel):
    id: int
    name: str
    location: str
    description: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True

# Violation Schemas
class ViolationBase(BaseModel):
    worker_label: str = "Worker #1"
    violation_type: str
    severity: str = "high"
    confidence: float = 0.90
    review_notes: Optional[str] = None
    policy_metadata: Optional[Dict[str, Any]] = None

class ViolationCreate(ViolationBase):
    inspection_id: int
    site_id: int

class ViolationUpdate(BaseModel):
    status: Optional[str] = None
    review_notes: Optional[str] = None
    assigned_to_id: Optional[int] = None

class ViolationRead(ViolationBase):
    id: int
    inspection_id: int
    site_id: int
    site_name: Optional[str] = None
    status: str
    assigned_to_id: Optional[int] = None
    created_at: datetime
    resolved_at: Optional[datetime] = None

    class Config:
        from_attributes = True

# Inspection Schemas
class InspectionBase(BaseModel):
    site_id: int
    notes: Optional[str] = None

class InspectionCreate(InspectionBase):
    pass

class InspectionRead(BaseModel):
    id: int
    uploader_id: int
    site_id: int
    media_type: str
    original_filename: str
    original_file_path: str
    annotated_file_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    upload_timestamp: datetime
    status: str
    safety_score: float
    workers_detected: int
    compliant_workers: int
    violators_count: int
    helmet_compliance: float
    vest_compliance: float
    boots_compliance: float
    duration_seconds: Optional[float] = None
    total_frames: Optional[int] = None
    processed_frames: Optional[int] = None
    notes: Optional[str] = None
    human_verified: bool
    verified_by_id: Optional[int] = None
    verified_at: Optional[datetime] = None
    processing_status: str

    class Config:
        from_attributes = True

# Detection Schemas
class DetectionRead(BaseModel):
    id: int
    frame_number: int
    frame_timestamp: float
    class_name: str
    confidence: float
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    worker_id: Optional[int] = None

    class Config:
        from_attributes = True

class InspectionDetailRead(InspectionRead):
    detections: List[DetectionRead] = []
    violations: List[ViolationRead] = []

class InspectionVerify(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None

# Safety Settings Schemas
class SafetySettingsRead(BaseModel):
    id: int
    pass_threshold: float
    helmet_weight: float
    vest_weight: float
    boots_weight: float
    critical_fail_on_missing_helmet: bool
    critical_fail_on_missing_vest: bool
    critical_fail_on_missing_boots: bool
    confidence_threshold: float
    video_sample_fps: float
    updated_at: datetime

    class Config:
        from_attributes = True

class SafetySettingsUpdate(BaseModel):
    pass_threshold: Optional[float] = None
    helmet_weight: Optional[float] = None
    vest_weight: Optional[float] = None
    boots_weight: Optional[float] = None
    critical_fail_on_missing_helmet: Optional[bool] = None
    critical_fail_on_missing_vest: Optional[bool] = None
    critical_fail_on_missing_boots: Optional[bool] = None
    confidence_threshold: Optional[float] = None
    video_sample_fps: Optional[float] = None

# Analytics Schemas
class DashboardSummary(BaseModel):
    total_inspections: int
    total_images_analyzed: int
    total_videos_analyzed: int
    total_workers_detected: int
    compliant_workers: int = 0
    non_compliant_workers: int = 0
    overall_compliance_percentage: float
    pass_count: int
    fail_count: int
    review_count: int
    total_violations: int
    high_risk_violations: int = 0
    pending_corrective_actions: int = 0
    resolved_violations: int = 0
    overdue_actions: int = 0
    average_safety_score: float
    open_violations_count: int
    has_historical_trends: bool = False
    inspections_trend_pct: Optional[float] = None
    violations_trend_pct: Optional[float] = None
    resolved_trend_pct: Optional[float] = None
    compliance_trend_pct: Optional[float] = None

# Reports Schemas
class ReportRead(BaseModel):
    id: int
    report_type: str
    file_path: str
    format: str
    title: str
    created_by_id: int
    created_at: datetime
    report_metadata: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True

# Safety Document & Chunk Schemas
class DocumentChunkRead(BaseModel):
    id: int
    document_id: int
    chunk_index: int
    page_number: int
    content: str
    section_title: Optional[str] = None
    token_count: int
    char_start: int
    char_end: int
    similarity_score: Optional[float] = None
    highlight: Optional[str] = None

    class Config:
        from_attributes = True

class SafetyDocumentRead(BaseModel):
    id: int
    title: str
    filename: str
    file_path: str
    file_size: int
    file_type: str
    total_pages: int
    chunk_count: int
    ocr_engine_used: str
    status: str
    document_type: str = "General Document"
    keywords: List[str] = []
    detected_errors: List[Dict[str, Any]] = []
    summary: Optional[str] = None
    metadata_info: Optional[Dict[str, Any]] = None
    uploaded_at: datetime
    uploader_id: Optional[int] = None

    class Config:
        from_attributes = True

class SafetyDocumentDetail(SafetyDocumentRead):
    chunks: List[DocumentChunkRead] = []

class DocumentSearchRequest(BaseModel):
    query: str
    top_k: int = 5
    document_id: Optional[int] = None  # If None, search across all documents
    min_score: float = 0.05
    highlight: bool = True

class AISearchAnswer(BaseModel):
    summary: str
    detailed_explanation: Optional[str] = None
    key_points: List[str] = []
    confidence_score: float
    citations: List[Dict[str, Any]] = []
    actionable_directive: Optional[str] = None
    matched_keywords: Optional[List[str]] = []
    query_type: Optional[str] = None

class DocumentSearchResult(BaseModel):
    query: str
    total_chunks_matched: int
    matched_chunks: List[DocumentChunkRead]
    ai_answer: AISearchAnswer
