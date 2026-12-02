from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship
from app.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True, nullable=False)
    full_name = Column(String(255), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(50), default="supervisor", nullable=False)  # "admin" or "supervisor"
    assigned_site_id = Column(Integer, ForeignKey("sites.id"), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    assigned_site = relationship("Site", back_populates="supervisors", foreign_keys=[assigned_site_id])
    inspections = relationship("Inspection", back_populates="uploader", foreign_keys="Inspection.uploader_id")


class Site(Base):
    __tablename__ = "sites"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), unique=True, index=True, nullable=False)
    location = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    supervisors = relationship("User", back_populates="assigned_site", foreign_keys="User.assigned_site_id")
    inspections = relationship("Inspection", back_populates="site", cascade="all, delete-orphan")
    violations = relationship("Violation", back_populates="site", cascade="all, delete-orphan")


class Inspection(Base):
    __tablename__ = "inspections"

    id = Column(Integer, primary_key=True, index=True)
    uploader_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False)
    media_type = Column(String(50), nullable=False)  # "image" or "video"
    original_filename = Column(String(255), nullable=False)
    original_file_path = Column(String(500), nullable=False)
    annotated_file_path = Column(String(500), nullable=True)
    thumbnail_path = Column(String(500), nullable=True)
    upload_timestamp = Column(DateTime, default=datetime.utcnow, index=True)

    # Safety metrics
    status = Column(String(50), default="PASS", index=True)  # "PASS", "FAIL", "REVIEW"
    safety_score = Column(Float, default=100.0)
    workers_detected = Column(Integer, default=0)
    compliant_workers = Column(Integer, default=0)
    violators_count = Column(Integer, default=0)
    helmet_compliance = Column(Float, default=100.0)
    vest_compliance = Column(Float, default=100.0)
    boots_compliance = Column(Float, default=100.0)

    # Video details (if video)
    duration_seconds = Column(Float, nullable=True)
    total_frames = Column(Integer, nullable=True)
    processed_frames = Column(Integer, nullable=True)

    # Inspection status & verification
    notes = Column(Text, nullable=True)
    human_verified = Column(Boolean, default=False)
    verified_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    verified_at = Column(DateTime, nullable=True)
    processing_status = Column(String(50), default="COMPLETED")  # "PROCESSING", "COMPLETED", "FAILED"

    # Relationships
    uploader = relationship("User", foreign_keys=[uploader_id], back_populates="inspections")
    site = relationship("Site", back_populates="inspections")
    detections = relationship("Detection", back_populates="inspection", cascade="all, delete-orphan")
    violations = relationship("Violation", back_populates="inspection", cascade="all, delete-orphan")


class Detection(Base):
    __tablename__ = "detections"

    id = Column(Integer, primary_key=True, index=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    frame_number = Column(Integer, default=0)
    frame_timestamp = Column(Float, default=0.0)
    class_name = Column(String(100), nullable=False)  # "person", "helmet", "vest", "boots"
    confidence = Column(Float, nullable=False)
    bbox_x1 = Column(Float, nullable=False)
    bbox_y1 = Column(Float, nullable=False)
    bbox_x2 = Column(Float, nullable=False)
    bbox_y2 = Column(Float, nullable=False)
    worker_id = Column(Integer, nullable=True)  # Associated worker ID if resolved

    inspection = relationship("Inspection", back_populates="detections")


class Violation(Base):
    __tablename__ = "violations"

    id = Column(Integer, primary_key=True, index=True)
    inspection_id = Column(Integer, ForeignKey("inspections.id"), nullable=False)
    site_id = Column(Integer, ForeignKey("sites.id"), nullable=False)
    worker_label = Column(String(100), default="Worker #1")
    violation_type = Column(String(100), nullable=False)  # "missing_helmet", "missing_vest", "missing_boots", "multiple_violations", "uncertain_detection"
    severity = Column(String(50), default="high")  # "low", "medium", "high", "critical"
    confidence = Column(Float, default=0.90)
    status = Column(String(50), default="Open")  # "Open", "Under Review", "Resolved"
    review_notes = Column(Text, nullable=True)
    policy_metadata = Column(JSON, nullable=True)  # Retrieved safety rules, standards, & corrective actions
    assigned_to_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    resolved_at = Column(DateTime, nullable=True)

    inspection = relationship("Inspection", back_populates="violations")
    site = relationship("Site", back_populates="violations")
    assigned_to = relationship("User", foreign_keys=[assigned_to_id])


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True)
    report_type = Column(String(50), nullable=False)  # "single_inspection", "site_summary", "date_range_summary"
    file_path = Column(String(500), nullable=False)
    format = Column(String(20), nullable=False)  # "pdf", "csv"
    title = Column(String(255), nullable=False)
    created_by_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    report_metadata = Column(JSON, nullable=True)

    created_by = relationship("User")


class SafetySettings(Base):
    __tablename__ = "safety_settings"

    id = Column(Integer, primary_key=True, index=True)
    pass_threshold = Column(Float, default=90.0)
    helmet_weight = Column(Float, default=0.40)
    vest_weight = Column(Float, default=0.35)
    boots_weight = Column(Float, default=0.25)
    critical_fail_on_missing_helmet = Column(Boolean, default=True)
    critical_fail_on_missing_vest = Column(Boolean, default=True)
    critical_fail_on_missing_boots = Column(Boolean, default=False)
    confidence_threshold = Column(Float, default=0.45)
    video_sample_fps = Column(Float, default=1.0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class SafetyDocument(Base):
    __tablename__ = "safety_documents"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)
    file_size = Column(Integer, default=0)
    file_type = Column(String(50), default="application/pdf")
    total_pages = Column(Integer, default=1)
    chunk_count = Column(Integer, default=0)
    ocr_engine_used = Column(String(100), default="PyMuPDF Native Text")
    status = Column(String(50), default="READY", index=True)  # "PROCESSING", "READY", "FAILED"
    document_type = Column(String(100), default="General Document")
    keywords = Column(JSON, default=list)
    detected_errors = Column(JSON, default=list)
    summary = Column(Text, nullable=True)
    metadata_info = Column(JSON, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow, index=True)
    uploader_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    uploader = relationship("User", foreign_keys=[uploader_id])
    chunks = relationship("DocumentChunk", back_populates="document", cascade="all, delete-orphan")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("safety_documents.id"), nullable=False, index=True)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer, default=1, index=True)
    content = Column(Text, nullable=False)
    section_title = Column(String(255), nullable=True)
    token_count = Column(Integer, default=0)
    char_start = Column(Integer, default=0)
    char_end = Column(Integer, default=0)
    metadata_info = Column(JSON, nullable=True)

    document = relationship("SafetyDocument", back_populates="chunks")

