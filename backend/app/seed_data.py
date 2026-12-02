import os
import cv2
import shutil
import subprocess
import numpy as np
from datetime import datetime, timedelta
from typing import List, Tuple
from sqlalchemy.orm import Session

from app.config import (
    UPLOADS_DIR, ANNOTATED_DIR,
    DEFAULT_ADMIN_EMAIL, DEFAULT_ADMIN_PASSWORD,
    DEFAULT_SUPERVISOR_EMAIL, DEFAULT_SUPERVISOR_PASSWORD
)
from app.models import User, Site, Inspection, Detection, Violation, SafetySettings
from app.security import get_password_hash
from app.dataset import ensure_dataset_image_local, get_dataset_image_entry
from app.yolo_detector import process_image, process_video

# Unique image mappings per site from construction-ppe.ndjson
SITE_MEDIA_MAPPING = {
    # Site 1: Metro Tower Site A
    "site1_metro_pass.jpg": "image718.jpg",      # Full compliant worker
    "site1_metro_fail.jpg": "image1264.jpg",     # 5 workers, missing helmets & boots
    # Site 2: Skyline Bridge Project
    "site2_skyline_pass.jpg": "image956.jpg",    # Compliant with gloves, boots, vest
    "site2_skyline_fail.jpg": "image1270.jpg",   # 3 workers, missing helmet violations
    # Site 3: Harbor Logistics Industrial Park
    "site3_harbor_pass.jpg": "image548.jpg",     # 3 workers, high-vis vests and helmets
    "site3_harbor_fail.jpg": "image1205.jpg",    # 3 workers, missing helmets and goggles
}

def prepare_site_image(target_filename: str) -> str:
    """
    Ensures the authentic dataset image is copied from construction-ppe.ndjson
    and processed with YOLOv8 annotations.
    """
    dest_upload = os.path.join(UPLOADS_DIR, target_filename)
    annotated_filename = f"annotated_{target_filename}"
    dest_annotated = os.path.join(ANNOTATED_DIR, annotated_filename)

    source_dataset_file = SITE_MEDIA_MAPPING.get(target_filename)
    if source_dataset_file:
        try:
            local_src = ensure_dataset_image_local(source_dataset_file)
            shutil.copyfile(local_src, dest_upload)
        except Exception as e:
            print(f"[SafeVision AI] Warning copying {source_dataset_file}: {e}")

    # Run annotation processing
    if os.path.exists(dest_upload):
        try:
            process_image(
                input_image_path=dest_upload,
                output_annotated_path=dest_annotated,
                conf_threshold=0.35
            )
        except Exception as e:
            print(f"[SafeVision AI] Error annotating {target_filename}: {e}")

    return dest_upload

def build_site_video(image_filenames: List[str], target_video_filename: str) -> Tuple[str, str, str]:
    """
    Builds a web-compatible H.264 MP4 video synthesized from construction-ppe.ndjson frames.
    Processes it through process_video to generate the annotated video and thumbnail.
    """
    raw_video_path = os.path.join(UPLOADS_DIR, target_video_filename)
    annotated_video_path = os.path.join(ANNOTATED_DIR, f"annotated_{target_video_filename}")
    temp_raw = raw_video_path + ".temp.mp4"

    w, h = 640, 640
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    out = cv2.VideoWriter(temp_raw, fourcc, 10.0, (w, h))

    for fn in image_filenames:
        try:
            lp = ensure_dataset_image_local(fn)
            im = cv2.imread(lp)
            if im is not None:
                im = cv2.resize(im, (w, h))
                for _ in range(25):  # 2.5 seconds per camera angle
                    out.write(im)
        except Exception as e:
            print(f"[SafeVision AI] Error adding frame {fn}: {e}")

    out.release()

    # Transcode raw to faststart H.264
    cmd = [
        "ffmpeg", "-y", "-i", temp_raw,
        "-c:v", "libx264", "-preset", "veryfast",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        raw_video_path
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if os.path.exists(temp_raw):
        try: os.remove(temp_raw)
        except Exception: pass

    # Run neural video processing to produce annotated video
    try:
        proc_result = process_video(
            input_video_path=raw_video_path,
            output_video_path=annotated_video_path,
            sample_fps=1.0,
            conf_threshold=0.35
        )
        thumb_name = os.path.basename(proc_result["thumbnail_path"])
    except Exception as e:
        print(f"[SafeVision AI] Video processing error: {e}")
        thumb_name = target_video_filename.replace(".mp4", "_thumb.jpg")

    rel_raw = f"/storage/uploads/{target_video_filename}"
    rel_ann = f"/storage/annotated/annotated_{target_video_filename}"
    rel_thumb = f"/storage/annotated/{thumb_name}"
    return rel_raw, rel_ann, rel_thumb

def seed_database(db: Session, force_refresh: bool = False):
    """
    Seeds safety settings, construction sites, users, and unique inspections & violations per site.
    All media is sourced 100% from construction-ppe.ndjson with distinct assets for each site.
    """
    # 1. Safety Settings
    settings = db.query(SafetySettings).first()
    if not settings:
        settings = SafetySettings(
            pass_threshold=90.0,
            helmet_weight=0.40,
            vest_weight=0.35,
            boots_weight=0.25,
            critical_fail_on_missing_helmet=True,
            critical_fail_on_missing_vest=True,
            critical_fail_on_missing_boots=False,
            confidence_threshold=0.45,
            video_sample_fps=1.0
        )
        db.add(settings)
        db.commit()

    # 2. Construction Sites
    sites = db.query(Site).all()
    if not sites:
        site1 = Site(
            name="Metro Tower Site A",
            location="Zone 4, Financial District, New York, NY",
            description="54-story commercial tower under primary superstructure construction."
        )
        site2 = Site(
            name="Skyline Bridge Project",
            location="North River Crossing, Hudson County, NJ",
            description="Bridge rehabilitation, girder placement, and high-altitude steel rigging."
        )
        site3 = Site(
            name="Harbor Logistics Industrial Park",
            location="Port Terminal Pier 14, Elizabeth, NJ",
            description="Warehouse construction, heavy concrete slab casting, and crane operations."
        )
        db.add_all([site1, site2, site3])
        db.commit()
        sites = [site1, site2, site3]

    # 3. Users (Admin and Supervisors)
    admin = db.query(User).filter(User.email == DEFAULT_ADMIN_EMAIL).first()
    if not admin:
        admin = User(
            email=DEFAULT_ADMIN_EMAIL,
            full_name="Alex Vance (Admin)",
            hashed_password=get_password_hash(DEFAULT_ADMIN_PASSWORD),
            role="admin",
            assigned_site_id=None,
            is_active=True
        )
        db.add(admin)

    supervisor1 = db.query(User).filter(User.email == DEFAULT_SUPERVISOR_EMAIL).first()
    if not supervisor1:
        supervisor1 = User(
            email=DEFAULT_SUPERVISOR_EMAIL,
            full_name="Marcus Vance",
            hashed_password=get_password_hash(DEFAULT_SUPERVISOR_PASSWORD),
            role="supervisor",
            assigned_site_id=sites[0].id,
            is_active=True
        )
        db.add(supervisor1)

    supervisor2 = db.query(User).filter(User.email == "sarah.chen@safevision.ai").first()
    if not supervisor2:
        supervisor2 = User(
            email="sarah.chen@safevision.ai",
            full_name="Sarah Chen",
            hashed_password=get_password_hash("Supervisor@123"),
            role="supervisor",
            assigned_site_id=sites[1].id,
            is_active=True
        )
        db.add(supervisor2)

    db.commit()

    # Seed initial safety documents if not already present
    seed_documents(db)

    # Check existing inspections
    existing_inspections = db.query(Inspection).count()
    if existing_inspections > 0 and not force_refresh:
        # Check if legacy duplicate filenames exist
        has_duplicates = db.query(Inspection).filter(Inspection.original_filename == "site_zone4_pass.jpg").count() > 1
        if not has_duplicates:
            return

    print("[SafeVision AI] Seeding distinct, authentic construction-ppe.ndjson media for ALL sites...")

    # Clear old seeded inspections if force refreshing or duplicate legacy records exist
    if force_refresh or existing_inspections > 0:
        db.query(Violation).delete()
        db.query(Detection).delete()
        db.query(Inspection).delete()
        db.commit()

    now = datetime.utcnow()

    # --- SITE 1: Metro Tower Site A ---
    prepare_site_image("site1_metro_pass.jpg")
    prepare_site_image("site1_metro_fail.jpg")
    v1_raw, v1_ann, v1_thumb = build_site_video(["image718.jpg", "image287.jpg"], "site1_metro_cctv.mp4")

    # --- SITE 2: Skyline Bridge Project ---
    prepare_site_image("site2_skyline_pass.jpg")
    prepare_site_image("site2_skyline_fail.jpg")
    v2_raw, v2_ann, v2_thumb = build_site_video(["image956.jpg", "image122.jpg"], "site2_skyline_rigging.mp4")

    # --- SITE 3: Harbor Logistics Industrial Park ---
    prepare_site_image("site3_harbor_pass.jpg")
    prepare_site_image("site3_harbor_fail.jpg")
    v3_raw, v3_ann, v3_thumb = build_site_video(["image548.jpg", "image381.jpg"], "site3_harbor_patrol.mp4")

    site_inspections = [
        # SITE 1 RECORDS (Metro Tower)
        {
            "site_id": sites[0].id,
            "uploader_id": supervisor1.id,
            "media_type": "image",
            "filename": "site1_metro_pass.jpg",
            "orig_path": "/storage/uploads/site1_metro_pass.jpg",
            "ann_path": "/storage/annotated/annotated_site1_metro_pass.jpg",
            "thumb_path": "/storage/annotated/annotated_site1_metro_pass_thumb.jpg",
            "score": 98.5,
            "status": "PASS",
            "workers": 1,
            "compliant": 1,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 100.0,
            "b_comp": 95.0,
            "days_ago": 0.2,
            "notes": "Morning perimeter scan on Zone 4 superstructure. Full PPE compliance verified.",
            "human_verified": True,
            "violations": []
        },
        {
            "site_id": sites[0].id,
            "uploader_id": supervisor1.id,
            "media_type": "image",
            "filename": "site1_metro_fail.jpg",
            "orig_path": "/storage/uploads/site1_metro_fail.jpg",
            "ann_path": "/storage/annotated/annotated_site1_metro_fail.jpg",
            "thumb_path": "/storage/annotated/annotated_site1_metro_fail_thumb.jpg",
            "score": 42.0,
            "status": "FAIL",
            "workers": 5,
            "compliant": 1,
            "violators": 4,
            "h_comp": 20.0,
            "v_comp": 60.0,
            "b_comp": 40.0,
            "days_ago": 1.1,
            "notes": "CRITICAL: Multiple scaffolding workers without helmets and certified boots.",
            "human_verified": True,
            "violations": [
                {
                    "worker_label": "Worker #2",
                    "type": "missing_helmet",
                    "severity": "critical",
                    "conf": 0.96,
                    "status": "Under Review",
                    "notes": "Subcontractor removed helmet during steel beam positioning."
                },
                {
                    "worker_label": "Worker #3",
                    "type": "missing_helmet",
                    "severity": "critical",
                    "conf": 0.94,
                    "status": "Open",
                    "notes": "Working at height without chin strap or hard hat."
                },
                {
                    "worker_label": "Worker #4",
                    "type": "missing_boots",
                    "severity": "high",
                    "conf": 0.91,
                    "status": "Resolved",
                    "notes": "Worker sent off-site to change into approved steel-toed boots."
                }
            ]
        },
        {
            "site_id": sites[0].id,
            "uploader_id": supervisor1.id,
            "media_type": "video",
            "filename": "site1_metro_cctv.mp4",
            "orig_path": v1_raw,
            "ann_path": v1_ann,
            "thumb_path": v1_thumb,
            "score": 94.0,
            "status": "PASS",
            "workers": 2,
            "compliant": 2,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 100.0,
            "b_comp": 90.0,
            "days_ago": 2.4,
            "notes": "Metro Tower CCTV automated frame stream. General adherence verified.",
            "human_verified": True,
            "violations": []
        },

        # SITE 2 RECORDS (Skyline Bridge)
        {
            "site_id": sites[1].id,
            "uploader_id": supervisor2.id,
            "media_type": "image",
            "filename": "site2_skyline_pass.jpg",
            "orig_path": "/storage/uploads/site2_skyline_pass.jpg",
            "ann_path": "/storage/annotated/annotated_site2_skyline_pass.jpg",
            "thumb_path": "/storage/annotated/annotated_site2_skyline_pass_thumb.jpg",
            "score": 96.0,
            "status": "PASS",
            "workers": 1,
            "compliant": 1,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 100.0,
            "b_comp": 100.0,
            "days_ago": 0.5,
            "notes": "Girder placement safety inspection. High-vis vest, helmet, and boots confirmed.",
            "human_verified": True,
            "violations": []
        },
        {
            "site_id": sites[1].id,
            "uploader_id": supervisor2.id,
            "media_type": "image",
            "filename": "site2_skyline_fail.jpg",
            "orig_path": "/storage/uploads/site2_skyline_fail.jpg",
            "ann_path": "/storage/annotated/annotated_site2_skyline_fail.jpg",
            "thumb_path": "/storage/annotated/annotated_site2_skyline_fail_thumb.jpg",
            "score": 62.5,
            "status": "FAIL",
            "workers": 3,
            "compliant": 1,
            "violators": 2,
            "h_comp": 33.3,
            "v_comp": 66.7,
            "b_comp": 100.0,
            "days_ago": 1.8,
            "notes": "Bridge suspension deck check. 2 workers observed without safety helmets.",
            "human_verified": False,
            "violations": [
                {
                    "worker_label": "Worker #1",
                    "type": "missing_helmet",
                    "severity": "critical",
                    "conf": 0.95,
                    "status": "Open",
                    "notes": "Unclipped helmet near deck edge."
                },
                {
                    "worker_label": "Worker #3",
                    "type": "missing_helmet",
                    "severity": "critical",
                    "conf": 0.92,
                    "status": "Open",
                    "notes": "Subcontractor team warned."
                }
            ]
        },
        {
            "site_id": sites[1].id,
            "uploader_id": supervisor2.id,
            "media_type": "video",
            "filename": "site2_skyline_rigging.mp4",
            "orig_path": v2_raw,
            "ann_path": v2_ann,
            "thumb_path": v2_thumb,
            "score": 92.5,
            "status": "PASS",
            "workers": 2,
            "compliant": 2,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 100.0,
            "b_comp": 90.0,
            "days_ago": 3.2,
            "notes": "High-altitude steel rigging live feed. Safe perimeter maintained.",
            "human_verified": True,
            "violations": []
        },

        # SITE 3 RECORDS (Harbor Logistics)
        {
            "site_id": sites[2].id,
            "uploader_id": supervisor1.id,
            "media_type": "image",
            "filename": "site3_harbor_pass.jpg",
            "orig_path": "/storage/uploads/site3_harbor_pass.jpg",
            "ann_path": "/storage/annotated/annotated_site3_harbor_pass.jpg",
            "thumb_path": "/storage/annotated/annotated_site3_harbor_pass_thumb.jpg",
            "score": 95.0,
            "status": "PASS",
            "workers": 3,
            "compliant": 3,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 100.0,
            "b_comp": 95.0,
            "days_ago": 0.8,
            "notes": "Concrete pouring team safety review. All personnel fully equipped.",
            "human_verified": True,
            "violations": []
        },
        {
            "site_id": sites[2].id,
            "uploader_id": supervisor1.id,
            "media_type": "image",
            "filename": "site3_harbor_fail.jpg",
            "orig_path": "/storage/uploads/site3_harbor_fail.jpg",
            "ann_path": "/storage/annotated/annotated_site3_harbor_fail.jpg",
            "thumb_path": "/storage/annotated/annotated_site3_harbor_fail_thumb.jpg",
            "score": 58.0,
            "status": "FAIL",
            "workers": 3,
            "compliant": 1,
            "violators": 2,
            "h_comp": 33.3,
            "v_comp": 66.7,
            "b_comp": 66.7,
            "days_ago": 2.1,
            "notes": "Dock warehouse excavation area. Multiple workers missing helmets near machinery.",
            "human_verified": True,
            "violations": [
                {
                    "worker_label": "Worker #1",
                    "type": "missing_helmet",
                    "severity": "critical",
                    "conf": 0.94,
                    "status": "Resolved",
                    "notes": "Safety stand-down conducted; gear equipped immediately."
                },
                {
                    "worker_label": "Worker #2",
                    "type": "missing_vest",
                    "severity": "high",
                    "conf": 0.89,
                    "status": "Open",
                    "notes": "Worker wearing dark jacket without reflective PPE."
                }
            ]
        },
        {
            "site_id": sites[2].id,
            "uploader_id": supervisor1.id,
            "media_type": "video",
            "filename": "site3_harbor_patrol.mp4",
            "orig_path": v3_raw,
            "ann_path": v3_ann,
            "thumb_path": v3_thumb,
            "score": 88.0,
            "status": "PASS",
            "workers": 2,
            "compliant": 2,
            "violators": 0,
            "h_comp": 100.0,
            "v_comp": 90.0,
            "b_comp": 85.0,
            "days_ago": 4.5,
            "notes": "Pier 14 perimeter surveillance camera. Active unloading operations.",
            "human_verified": False,
            "violations": []
        }
    ]

    for item in site_inspections:
        ins = Inspection(
            uploader_id=item["uploader_id"],
            site_id=item["site_id"],
            media_type=item["media_type"],
            original_filename=item["filename"],
            original_file_path=item["orig_path"],
            annotated_file_path=item["ann_path"],
            thumbnail_path=item["thumb_path"],
            upload_timestamp=now - timedelta(days=item["days_ago"]),
            status=item["status"],
            safety_score=item["score"],
            workers_detected=item["workers"],
            compliant_workers=item["compliant"],
            violators_count=item["violators"],
            helmet_compliance=item["h_comp"],
            vest_compliance=item["v_comp"],
            boots_compliance=item["b_comp"],
            notes=item["notes"],
            human_verified=item["human_verified"],
            verified_by_id=item["uploader_id"] if item["human_verified"] else None,
            verified_at=(now - timedelta(days=item["days_ago"] - 0.1)) if item["human_verified"] else None,
            processing_status="COMPLETED"
        )
        db.add(ins)
        db.commit()
        db.refresh(ins)

        for v in item["violations"]:
            viol = Violation(
                inspection_id=ins.id,
                site_id=ins.site_id,
                worker_label=v["worker_label"],
                violation_type=v["type"],
                severity=v["severity"],
                confidence=v["conf"],
                status=v["status"],
                review_notes=v["notes"],
                assigned_to_id=ins.uploader_id,
                created_at=ins.upload_timestamp,
                resolved_at=now if v["status"] == "Resolved" else None
            )
            db.add(viol)

    db.commit()
    print("[SafeVision AI] Unique multi-site database seed completed successfully.")


def seed_documents(db: Session):
    from app.models import SafetyDocument, DocumentChunk, User
    from app.config import DOCUMENTS_DIR
    from app.document_engine import (
        DocumentExtractor,
        DocumentChunker,
        DocumentClassifier,
        DocumentKeywordExtractor,
        DocumentErrorDetector
    )
    from reportlab.lib.pagesizes import letter
    from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib import colors

    existing = db.query(SafetyDocument).first()
    if existing:
        return

    admin = db.query(User).filter(User.role == "admin").first()
    admin_id = admin.id if admin else 1

    sample_filename = "osha_1926_construction_safety_manual.pdf"
    target_path = DOCUMENTS_DIR / sample_filename

    try:
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            'DocTitle',
            parent=styles['Heading1'],
            fontSize=18,
            leading=22,
            textColor=colors.HexColor('#0f172a'),
            spaceAfter=12
        )
        h2_style = ParagraphStyle(
            'DocH2',
            parent=styles['Heading2'],
            fontSize=12,
            leading=16,
            textColor=colors.HexColor('#d97706'),
            spaceBefore=10,
            spaceAfter=4
        )
        body_style = ParagraphStyle(
            'DocBody',
            parent=styles['Normal'],
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor('#334155'),
            spaceAfter=6
        )

        doc_pdf = SimpleDocTemplate(str(target_path), pagesize=letter, rightMargin=36, leftMargin=36, topMargin=36, bottomMargin=36)
        story = [
            Paragraph("OSHA 1926 Workplace Construction Safety & PPE Manual", title_style),
            Paragraph("SafeVision AI Mandatory Workplace Compliance Guidelines • Revision 4.2", body_style),
            Spacer(1, 12),

            Paragraph("SECTION 1: PERSONAL PROTECTIVE EQUIPMENT (PPE) MANDATES (1926.95)", h2_style),
            Paragraph("1.1 Head Protection (1926.100): All employees working in areas where there is a possible danger of head injury from impact, falling or flying objects, or from electrical shock and burns, shall be protected by protective helmets meeting ANSI Z89.1 standards. Hard hats must be inspected daily for cracks, dents, and suspension wear. Chin straps are mandatory when working at heights exceeding 6 feet or in high wind conditions.", body_style),
            Paragraph("1.2 High-Visibility Safety Apparel (1926.201): All workers exposed to public vehicular traffic, heavy construction equipment, or operating in low-light environments must wear ANSI/ISEA 107 Class 2 or Class 3 high-visibility safety vests with 360-degree retroreflective striping. Vests must remain fully zipped and clean at all times.", body_style),
            Paragraph("1.3 Protective Footwear (1926.96): Steel-toe or ASTM F2413 compliant safety boots with puncture-resistant soles and ankle support are mandatory on all active construction sites. Tennis shoes, sandals, or soft leather boots are strictly prohibited.", body_style),
            Spacer(1, 8),

            Paragraph("SECTION 2: FALL PROTECTION & WORKING AT HEIGHTS (1926.501)", h2_style),
            Paragraph("2.1 Duty to Have Fall Protection: Employers must provide fall protection systems whenever an employee is on a walking/working surface with an unprotected side or edge that is 6 feet (1.8 m) or more above a lower level. Approved systems include guardrail systems, safety net systems, or personal fall arrest systems (PFAS).", body_style),
            Paragraph("2.2 Personal Fall Arrest Systems (1926.502): PFAS components including full body harnesses, shock-absorbing lanyards, and self-retracting lifelines (SRLs) must be inspected prior to each shift. Harness D-rings must be centered between shoulder blades. Anchorage points must be capable of supporting at least 5,000 lbs (22.2 kN) per employee attached.", body_style),
            Paragraph("2.3 Scaffolding Regulations (1926.451): Scaffolds must be erected, moved, dismantled, or altered only under the supervision of a competent person. Guardrails (top-rail at 38 to 45 inches and mid-rail) and toe-boards (minimum 3.5 inches high) are required on all open sides of platforms 10 feet or higher.", body_style),
            Spacer(1, 8),

            Paragraph("SECTION 3: HAZARD COMMUNICATION & CHEMICAL PROTOCOLS (1910.1200)", h2_style),
            Paragraph("3.1 Safety Data Sheets (SDS): Up-to-date SDS sheets must be readily accessible in the site safety office for every chemical and solvent stored on-site. Chemical secondary containers must be labeled with GHS pictograms, product identifiers, and hazard statements.", body_style),
            Paragraph("3.2 Eye & Face Protection (1926.102): ANSI Z87.1 approved safety glasses with side shields, chemical splash goggles, or full-face shields are mandatory during welding, grinding, cutting, chemical handling, and pneumatic tool operations.", body_style),
            Spacer(1, 8),

            Paragraph("SECTION 4: VIOLATIONS, ENFORCEMENT & ESCALATION MATRIX", h2_style),
            Paragraph("4.1 Tier 1 Infraction (Minor): Improperly worn PPE (e.g. unzipped vest) results in an immediate verbal safety correction, written field note, and re-inspection within 60 minutes.", body_style),
            Paragraph("4.2 Tier 2 Infraction (Severe): Missing hard hat or safety boots in active zones triggers immediate work stoppage for the worker, mandatory safety refresher training, and a formal safety violation logged into SafeVision AI.", body_style),
            Paragraph("4.3 Tier 3 Infraction (Critical): Working at height exceeding 6 feet without fall arrest or tampering with safety guardrails incurs immediate site expulsion, disciplinary hearing, and a critical incident report forwarded to OSHA and executive management.", body_style)
        ]
        doc_pdf.build(story)

        pages_data, engine_used = DocumentExtractor.extract_document(target_path, mime_type="application/pdf")
        full_text = "\n\n".join(p.get("text", "") for p in pages_data)
        doc_type, _ = DocumentClassifier.classify_document(full_text, sample_filename)
        keywords = DocumentKeywordExtractor.extract_keywords(full_text, top_n=12)
        detected_errors = DocumentErrorDetector.find_errors(pages_data, full_text, doc_type)
        raw_chunks = DocumentChunker.chunk_pages(pages_data, target_chunk_size=480, chunk_overlap=80)

        doc_record = SafetyDocument(
            title="OSHA 1926 Workplace Construction Safety & PPE Policy Manual",
            filename=sample_filename,
            file_path=f"/storage/documents/{sample_filename}",
            file_size=target_path.stat().st_size,
            file_type="application/pdf",
            total_pages=len(pages_data),
            chunk_count=len(raw_chunks),
            ocr_engine_used=engine_used,
            status="READY",
            document_type=doc_type,
            keywords=keywords,
            detected_errors=detected_errors,
            summary="Comprehensive OSHA 1926 construction workplace safety, PPE standards, fall protection, and violation enforcement guidelines.",
            uploader_id=admin_id
        )
        db.add(doc_record)
        db.commit()
        db.refresh(doc_record)

        for c in raw_chunks:
            chunk_obj = DocumentChunk(
                document_id=doc_record.id,
                chunk_index=c["chunk_index"],
                page_number=c["page_number"],
                content=c["content"],
                section_title=c.get("section_title"),
                token_count=c.get("token_count", 0),
                char_start=c.get("char_start", 0),
                char_end=c.get("char_end", 0),
                metadata_info={"page": c["page_number"]}
            )
            db.add(chunk_obj)

        db.commit()
        print(f"[SafeVision AI] Seeded sample safety document: {doc_record.title} ({len(raw_chunks)} chunks).")
    except Exception as e:
        print(f"[SafeVision AI] Note on document seeding: {e}")

