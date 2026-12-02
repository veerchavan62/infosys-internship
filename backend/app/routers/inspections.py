import os
import shutil
import uuid
from typing import List, Optional
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status, Response, Query
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from app.config import UPLOADS_DIR, ANNOTATED_DIR, REPORTS_DIR
from app.database import get_db
from app.models import User, Site, Inspection, Detection, Violation, SafetySettings
from app.schemas import InspectionRead, InspectionDetailRead, InspectionVerify
from app.security import get_current_user, require_supervisor_or_admin
from app.yolo_detector import process_image, process_video, ensure_web_compatible_video
from app.reporting import generate_inspection_pdf, export_inspections_to_csv
from app.policy_engine import PolicyRetrievalEngine

router = APIRouter(prefix="/api/inspections", tags=["Inspections"])

ALLOWED_IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
ALLOWED_VIDEO_EXTS = {".mp4", ".avi", ".mov", ".mkv"}
MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024  # 100MB

@router.get("/export/csv")
def export_inspections_csv(
    site_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Inspection)
    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Inspection.site_id == current_user.assigned_site_id)
    elif site_id:
        query = query.filter(Inspection.site_id == site_id)

    inspections = query.order_by(Inspection.upload_timestamp.desc()).all()
    sites = {s.id: s.name for s in db.query(Site).all()}
    users = {u.id: u.full_name for u in db.query(User).all()}

    csv_data = export_inspections_to_csv(inspections, sites, users)

    filename = f"SafeVision_Inspections_Export_{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}.csv"
    encoded_csv = csv_data.encode("utf-8-sig")
    return Response(
        content=encoded_csv,
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Content-Type": "text/csv; charset=utf-8",
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )

@router.post("/upload", response_model=InspectionDetailRead)
async def upload_inspection(
    file: UploadFile = File(...),
    site_id: int = Form(...),
    notes: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_supervisor_or_admin)
):
    # Verify site
    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise HTTPException(status_code=400, detail="Invalid site selected")

    # If supervisor, verify site assignment
    if current_user.role == "supervisor" and current_user.assigned_site_id and current_user.assigned_site_id != site_id:
        raise HTTPException(status_code=403, detail="Supervisor can only submit inspections for their assigned site")

    # Validate file extension
    file_ext = os.path.splitext(file.filename)[1].lower()
    is_image = file_ext in ALLOWED_IMAGE_EXTS
    is_video = file_ext in ALLOWED_VIDEO_EXTS

    if not is_image and not is_video:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported format '{file_ext}'. Supported: JPG, PNG, MP4, AVI, MOV"
        )

    media_type = "image" if is_image else "video"
    unique_id = uuid.uuid4().hex[:10]
    safe_filename = f"{datetime.utcnow().strftime('%Y%m%d_%H%M%S')}_{unique_id}_{file.filename}"
    upload_path = os.path.join(UPLOADS_DIR, safe_filename)

    # Save uploaded file
    try:
        with open(upload_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save upload: {str(e)}")

    # Ensure raw video is transcoded to faststart web H.264
    if is_video:
        upload_path = ensure_web_compatible_video(upload_path)
        safe_filename = os.path.basename(upload_path)

    # Fetch active safety settings
    settings = db.query(SafetySettings).first()

    # Process media with YOLOv8 engine
    annotated_filename = f"annotated_{safe_filename}"
    annotated_path = os.path.join(ANNOTATED_DIR, annotated_filename)

    try:
        if is_image:
            proc_result = process_image(
                input_image_path=upload_path,
                output_annotated_path=annotated_path,
                conf_threshold=settings.confidence_threshold if settings else 0.40,
                settings=settings
            )
            duration_sec = None
            total_frames = None
            processed_frames = None
        else:
            proc_result = process_video(
                input_video_path=upload_path,
                output_video_path=annotated_path,
                sample_fps=settings.video_sample_fps if settings else 1.0,
                conf_threshold=settings.confidence_threshold if settings else 0.40,
                settings=settings
            )
            duration_sec = proc_result.get("duration_seconds")
            total_frames = proc_result.get("total_frames")
            processed_frames = proc_result.get("processed_frames")
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"AI Vision processing failed: {str(e)}"
        )

    metrics = proc_result["metrics"]

    # Relative paths for frontend serving
    rel_original = f"/storage/uploads/{safe_filename}"
    rel_annotated = f"/storage/annotated/{os.path.basename(proc_result['annotated_path'])}"
    rel_thumb = f"/storage/annotated/{os.path.basename(proc_result['thumbnail_path'])}"

    # Create Inspection record
    inspection = Inspection(
        uploader_id=current_user.id,
        site_id=site_id,
        media_type=media_type,
        original_filename=file.filename,
        original_file_path=rel_original,
        annotated_file_path=rel_annotated,
        thumbnail_path=rel_thumb,
        upload_timestamp=datetime.utcnow(),
        status=metrics["status"],
        safety_score=metrics["safety_score"],
        workers_detected=len(proc_result["workers"]),
        compliant_workers=metrics["compliant_workers"],
        violators_count=metrics["violators_count"],
        helmet_compliance=metrics["helmet_compliance"],
        vest_compliance=metrics["vest_compliance"],
        boots_compliance=metrics["boots_compliance"],
        duration_seconds=duration_sec,
        total_frames=total_frames,
        processed_frames=processed_frames,
        notes=notes,
        human_verified=False,
        processing_status="COMPLETED"
    )
    db.add(inspection)
    db.commit()
    db.refresh(inspection)

    # Save Detections
    for det in proc_result["raw_detections"]:
        d_rec = Detection(
            inspection_id=inspection.id,
            frame_number=det.get("frame_number", 0),
            frame_timestamp=det.get("frame_timestamp", 0.0),
            class_name=det["class_name"],
            confidence=det["confidence"],
            bbox_x1=det["bbox_x1"],
            bbox_y1=det["bbox_y1"],
            bbox_x2=det["bbox_x2"],
            bbox_y2=det["bbox_y2"],
            worker_id=det.get("worker_id")
        )
        db.add(d_rec)

    # Save Violations with Context-Aware Knowledge Base Policy Retrieval
    for viol in metrics["violations"]:
        policy_meta = PolicyRetrievalEngine.retrieve_policy_for_violation(viol["violation_type"], db)
        v_rec = Violation(
            inspection_id=inspection.id,
            site_id=site_id,
            worker_label=viol["worker_label"],
            violation_type=viol["violation_type"],
            severity=viol["severity"],
            confidence=viol["confidence"],
            status="Open",
            review_notes=viol.get("description"),
            policy_metadata=policy_meta,
            assigned_to_id=current_user.id,
            created_at=datetime.utcnow()
        )
        db.add(v_rec)

    db.commit()
    db.refresh(inspection)

    # Enrich site and uploader names
    inspection.site_name = site.name
    inspection.uploader_name = current_user.full_name
    return inspection

@router.get("", response_model=List[InspectionRead])
def list_inspections(
    site_id: Optional[int] = None,
    status_filter: Optional[str] = None,
    media_type: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Inspection)

    # Role constraint: supervisors only view assigned site if assigned
    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Inspection.site_id == current_user.assigned_site_id)
    elif site_id:
        query = query.filter(Inspection.site_id == site_id)

    if status_filter:
        query = query.filter(Inspection.status == status_filter.upper())
    if media_type:
        query = query.filter(Inspection.media_type == media_type.lower())
    if search:
        query = query.filter(Inspection.original_filename.ilike(f"%{search}%"))

    inspections = query.order_by(Inspection.upload_timestamp.desc()).offset(skip).limit(limit).all()

    # Preload site and user names
    sites = {s.id: s.name for s in db.query(Site).all()}
    users = {u.id: u.full_name for u in db.query(User).all()}

    for ins in inspections:
        ins.site_name = sites.get(ins.site_id, "Unknown Site")
        ins.uploader_name = users.get(ins.uploader_id, "Unknown User")
        ins.violations_count = len(ins.violations) if ins.violations else 0

    return inspections

@router.get("/{inspection_id}", response_model=InspectionDetailRead)
def get_inspection_detail(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    inspection = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")

    if current_user.role == "supervisor" and current_user.assigned_site_id and current_user.assigned_site_id != inspection.site_id:
        raise HTTPException(status_code=403, detail="Access denied to inspections outside assigned site")

    site = db.query(Site).filter(Site.id == inspection.site_id).first()
    uploader = db.query(User).filter(User.id == inspection.uploader_id).first()

    inspection.site_name = site.name if site else "Unknown Site"
    inspection.uploader_name = uploader.full_name if uploader else "Unknown User"
    inspection.violations_count = len(inspection.violations) if inspection.violations else 0

    # Ensure violations have context-aware policy metadata retrieved from Knowledge Base
    if inspection.violations:
        PolicyRetrievalEngine.enrich_inspection_violations(inspection.violations, db)

    return inspection

@router.get("/{inspection_id}/policies")
def get_inspection_safety_policies(
    inspection_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieves all safety rules, compliance requirements, and corrective actions
    mapped from the Document Knowledge Base for this inspection's violations.
    """
    inspection = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")

    violations = db.query(Violation).filter(Violation.inspection_id == inspection_id).all()
    PolicyRetrievalEngine.enrich_inspection_violations(violations, db)

    policies = []
    for v in violations:
        meta = v.policy_metadata or PolicyRetrievalEngine.retrieve_policy_for_violation(v.violation_type, db)
        policies.append({
            "violation_id": v.id,
            "worker_label": v.worker_label,
            "violation_type": v.violation_type,
            "severity": v.severity,
            "confidence": v.confidence,
            "policy": meta
        })

    return {
        "inspection_id": inspection_id,
        "total_violations": len(violations),
        "safety_score": inspection.safety_score,
        "status": inspection.status,
        "policies": policies
    }

@router.patch("/{inspection_id}/verify", response_model=InspectionDetailRead)
def verify_inspection(
    inspection_id: int,
    verify_data: InspectionVerify,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_supervisor_or_admin)
):
    inspection = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")

    if verify_data.status:
        inspection.status = verify_data.status.upper()
    if verify_data.notes:
        existing_notes = inspection.notes or ""
        inspection.notes = f"{existing_notes}\n[Review by {current_user.full_name}]: {verify_data.notes}".strip()

    inspection.human_verified = True
    inspection.verified_by_id = current_user.id
    inspection.verified_at = datetime.utcnow()

    db.commit()
    db.refresh(inspection)

    site = db.query(Site).filter(Site.id == inspection.site_id).first()
    uploader = db.query(User).filter(User.id == inspection.uploader_id).first()
    inspection.site_name = site.name if site else "Unknown Site"
    inspection.uploader_name = uploader.full_name if uploader else "Unknown User"

    return inspection

@router.get("/{inspection_id}/report/pdf")
def download_inspection_pdf(
    inspection_id: int,
    disposition: str = Query("attachment", description="attachment or inline"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    inspection = db.query(Inspection).filter(Inspection.id == inspection_id).first()
    if not inspection:
        raise HTTPException(status_code=404, detail="Inspection not found")

    site = db.query(Site).filter(Site.id == inspection.site_id).first()
    uploader = db.query(User).filter(User.id == inspection.uploader_id).first()
    violations = db.query(Violation).filter(Violation.inspection_id == inspection_id).all()

    pdf_filename = f"SafeVision_Inspection_Report_{inspection.id:06d}.pdf"
    pdf_path = os.path.join(REPORTS_DIR, pdf_filename)

    generate_inspection_pdf(
        inspection=inspection,
        violations=violations,
        site_name=site.name if site else "Main Site",
        supervisor_name=uploader.full_name if uploader else "Inspector",
        output_pdf_path=pdf_path
    )

    disp = "inline" if disposition == "inline" else "attachment"
    return FileResponse(
        pdf_path,
        media_type="application/pdf",
        filename=pdf_filename if disp == "attachment" else None,
        headers={
            "Content-Disposition": f'{disp}; filename="{pdf_filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition"
        }
    )
