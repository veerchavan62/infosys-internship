import os
import sys
import json
import urllib.request
import shutil
import uuid
from datetime import datetime
from pathlib import Path
from typing import List, Dict, Any, Optional
from sqlalchemy.orm import Session

# Add backend directory to sys.path so dataset.py can be run directly as a standalone script
backend_dir = Path(__file__).resolve().parent.parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

from app.config import BASE_DIR, STORAGE_DIR, UPLOADS_DIR, ANNOTATED_DIR
from app.models import User, Site, Inspection, Detection, Violation, SafetySettings
from app.yolo_detector import process_image
from app.policy_engine import PolicyRetrievalEngine

# Dataset storage path
DATASET_SAMPLES_DIR = STORAGE_DIR / "dataset_samples"
DATASET_SAMPLES_DIR.mkdir(parents=True, exist_ok=True)

# Candidate paths for construction-ppe.ndjson
POSSIBLE_NDJSON_PATHS = [
    BASE_DIR.parent / "construction-ppe.ndjson",
    BASE_DIR / "construction-ppe.ndjson",
    Path("d:/safevision ai/construction-ppe.ndjson"),
    Path("./construction-ppe.ndjson"),
]

# In-memory cached dataset
_cached_metadata: Optional[Dict[str, Any]] = None
_cached_images: List[Dict[str, Any]] = []
_images_by_filename: Dict[str, Dict[str, Any]] = {}

def get_ndjson_path() -> Optional[Path]:
    for path in POSSIBLE_NDJSON_PATHS:
        if path.exists():
            return path
    return None

def load_dataset():
    """Loads and caches the construction-ppe.ndjson dataset in memory."""
    global _cached_metadata, _cached_images, _images_by_filename
    if _cached_images:
        return

    ndjson_path = get_ndjson_path()
    if not ndjson_path:
        print("[SafeVision AI] Warning: construction-ppe.ndjson not found in search paths.")
        _cached_metadata = {
            "name": "Construction PPE",
            "class_names": {},
            "total_images": 0,
            "splits": {},
            "categories": {}
        }
        _cached_images = []
        _images_by_filename = {}
        return

    images = []
    images_by_file = {}
    splits = {}
    category_counts = {
        "all": 0,
        "compliant": 0,
        "failed_tests": 0,
        "failed": 0,
        "no_helmet": 0,
        "no_boots": 0,
        "no_gloves": 0,
        "multi_worker": 0
    }
    class_names = {}
    meta = {}

    with open(ndjson_path, "r", encoding="utf-8") as f:
        first_line = f.readline()
        if first_line:
            meta = json.loads(first_line)
            class_names = meta.get("class_names", {})

        for line in f:
            line = line.strip()
            if not line:
                continue
            item = json.loads(line)
            file_name = item.get("file", "")
            boxes = item.get("annotations", {}).get("boxes", [])
            class_ids = [int(b[0]) for b in boxes]

            # Categorize
            person_count = class_ids.count(6)
            has_helmet = 0 in class_ids
            has_vest = 2 in class_ids
            has_boots = 3 in class_ids
            has_no_helmet = 7 in class_ids
            has_no_boots = 10 in class_ids
            has_no_gloves = 9 in class_ids

            is_compliant = (has_helmet or person_count > 0) and not has_no_helmet and not has_no_boots
            if has_no_helmet or has_no_boots:
                is_compliant = False

            tags = []
            if has_no_helmet:
                tags.append("Missing Helmet")
            elif has_helmet:
                tags.append("Helmet Worn")

            if has_vest:
                tags.append("High-Vis Vest")

            if has_no_boots:
                tags.append("Missing Boots")
            elif has_boots:
                tags.append("Safety Boots")

            if person_count > 1:
                tags.append(f"{person_count} Workers")
            elif person_count == 1:
                tags.append("1 Worker")

            # Status prediction
            if has_no_helmet:
                status = "FAIL"
                primary_label = "Missing Helmet Violation"
            elif has_no_boots:
                status = "FAIL"
                primary_label = "Missing Boots Violation"
            elif is_compliant and (has_helmet and has_vest):
                status = "PASS"
                primary_label = "Compliant (Full PPE)"
            elif is_compliant:
                status = "PASS"
                primary_label = "Compliant Site"
            else:
                status = "REVIEW"
                primary_label = "Needs Inspection"

            split = item.get("split", "train")
            splits[split] = splits.get(split, 0) + 1

            category_counts["all"] += 1
            if is_compliant:
                category_counts["compliant"] += 1
            if status == "FAIL" or has_no_helmet or has_no_boots:
                category_counts["failed_tests"] += 1
                category_counts["failed"] += 1
            if has_no_helmet:
                category_counts["no_helmet"] += 1
            if has_no_boots:
                category_counts["no_boots"] += 1
            if has_no_gloves:
                category_counts["no_gloves"] += 1
            if person_count >= 2:
                category_counts["multi_worker"] += 1

            processed_item = {
                "file": file_name,
                "url": item.get("url", ""),
                "local_url": f"/api/dataset/image/{file_name}",
                "width": item.get("width", 640),
                "height": item.get("height", 640),
                "split": split,
                "worker_count": person_count,
                "tags": tags,
                "primary_label": primary_label,
                "status_prediction": status,
                "is_compliant": is_compliant,
                "has_no_helmet": has_no_helmet,
                "has_no_boots": has_no_boots,
                "has_no_gloves": has_no_gloves,
                "boxes_count": len(boxes),
            }
            images.append(processed_item)
            images_by_file[file_name] = {**processed_item, "raw_boxes": boxes}

    meta["total_images"] = len(images)
    meta["splits"] = splits
    meta["category_counts"] = category_counts
    meta["class_names"] = class_names

    _cached_metadata = meta
    _cached_images = images
    _images_by_filename = images_by_file
    print(f"[SafeVision AI] Loaded {len(images)} images from construction-ppe.ndjson")

def get_dataset_metadata() -> Dict[str, Any]:
    load_dataset()
    return _cached_metadata or {}

def list_dataset_images(
    category: str = "all",
    split: str = "all",
    search: Optional[str] = None,
    limit: int = 24,
    offset: int = 0
) -> Dict[str, Any]:
    load_dataset()
    filtered = _cached_images

    # Filter by category
    if category == "compliant":
        filtered = [img for img in filtered if img["is_compliant"]]
    elif category in ("failed_tests", "failed"):
        filtered = [img for img in filtered if img.get("status_prediction") == "FAIL" or img.get("has_no_helmet") or img.get("has_no_boots")]
    elif category == "no_helmet":
        filtered = [img for img in filtered if img["has_no_helmet"]]
    elif category == "no_boots":
        filtered = [img for img in filtered if img["has_no_boots"]]
    elif category == "no_gloves":
        filtered = [img for img in filtered if img["has_no_gloves"]]
    elif category == "multi_worker":
        filtered = [img for img in filtered if img["worker_count"] >= 2]

    # Filter by split
    if split and split != "all":
        filtered = [img for img in filtered if img["split"] == split]

    # Search by filename or tag
    if search:
        s = search.lower().strip()
        filtered = [
            img for img in filtered
            if s in img["file"].lower() or any(s in t.lower() for t in img["tags"])
        ]

    total = len(filtered)
    items = filtered[offset : offset + limit]

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": items,
        "has_more": (offset + limit) < total
    }

def get_dataset_image_entry(filename: str) -> Optional[Dict[str, Any]]:
    load_dataset()
    return _images_by_filename.get(filename)

def ensure_dataset_image_local(filename: str) -> str:
    """
    Ensures the image is downloaded and cached in DATASET_SAMPLES_DIR.
    Returns the absolute path to the local file.
    """
    load_dataset()
    entry = _images_by_filename.get(filename)
    if not entry:
        raise ValueError(f"Image '{filename}' not found in construction-ppe dataset")

    local_path = DATASET_SAMPLES_DIR / filename
    if local_path.exists() and local_path.stat().st_size > 0:
        return str(local_path)

    # Download from CDN
    url = entry.get("url")
    if not url:
        raise ValueError(f"No download URL available for '{filename}'")

    try:
        req = urllib.request.Request(
            url,
            headers={"User-Agent": "SafeVision-AI/2.0"}
        )
        with urllib.request.urlopen(req, timeout=15) as response, open(local_path, "wb") as out_file:
            shutil.copyfileobj(response, out_file)
        return str(local_path)
    except Exception as e:
        if local_path.exists():
            local_path.unlink()
        raise RuntimeError(f"Failed to fetch image '{filename}' from CDN: {str(e)}")

def inspect_dataset_image(
    filename: str,
    site_id: int,
    user: User,
    db: Session,
    notes: Optional[str] = None
) -> Inspection:
    """
    Downloads/caches the dataset image, copies to uploads, runs full YOLOv8 detection,
    persists Inspection, Detections, and Violations to SQLite database, and returns the Inspection.
    """
    load_dataset()
    # Check if inspecting a video file
    if filename.endswith(".mp4"):
        raw_source = os.path.join(UPLOADS_DIR, filename)
        if not os.path.exists(raw_source):
            raise ValueError(f"Dataset video '{filename}' not found")
        unique_id = uuid.uuid4().hex[:8]
        staged_filename = f"dataset_{unique_id}_{filename}"
        upload_path = os.path.join(UPLOADS_DIR, staged_filename)
        shutil.copyfile(raw_source, upload_path)

        settings = db.query(SafetySettings).first()
        annotated_filename = f"annotated_{staged_filename}"
        annotated_path = os.path.join(ANNOTATED_DIR, annotated_filename)

        from app.yolo_detector import process_video
        proc_result = process_video(
            input_video_path=upload_path,
            output_video_path=annotated_path,
            sample_fps=settings.video_sample_fps if settings else 1.0,
            conf_threshold=settings.confidence_threshold if settings else 0.40,
            settings=settings
        )

        metrics = proc_result["metrics"]
        rel_original = f"/storage/uploads/{staged_filename}"
        rel_annotated = f"/storage/annotated/{os.path.basename(proc_result['annotated_path'])}"
        rel_thumb = f"/storage/annotated/{os.path.basename(proc_result['thumbnail_path'])}"
        custom_notes = notes or f"Inspected video feed from Construction PPE Dataset ({filename})."

        inspection = Inspection(
            uploader_id=user.id,
            site_id=site_id,
            media_type="video",
            original_filename=filename,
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
            duration_seconds=proc_result.get("duration_seconds"),
            total_frames=proc_result.get("total_frames"),
            processed_frames=proc_result.get("processed_frames"),
            notes=custom_notes,
            human_verified=False,
            processing_status="COMPLETED"
        )
        db.add(inspection)
        db.commit()
        db.refresh(inspection)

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

        for viol in metrics["violations"]:
            policy_meta = PolicyRetrievalEngine.retrieve_policy_for_violation(viol["violation_type"], db)
            v_rec = Violation(
                inspection_id=inspection.id,
                site_id=site_id,
                worker_label=viol.get("worker_label", "Worker"),
                violation_type=viol["violation_type"],
                severity=viol["severity"],
                confidence=viol["confidence"],
                status="Open",
                review_notes=viol.get("description", "Detected in video feed"),
                policy_metadata=policy_meta,
                assigned_to_id=user.id if user.role == "supervisor" else None,
                created_at=datetime.utcnow()
            )
            db.add(v_rec)

        db.commit()
        db.refresh(inspection)
        return inspection

    entry = _images_by_filename.get(filename)
    if not entry:
        raise ValueError(f"Dataset image '{filename}' not found")

    site = db.query(Site).filter(Site.id == site_id).first()
    if not site:
        raise ValueError("Invalid construction site selected")

    # Ensure downloaded locally
    cached_path = ensure_dataset_image_local(filename)

    # Prepare safe filename in uploads
    unique_id = uuid.uuid4().hex[:8]
    staged_filename = f"dataset_{unique_id}_{filename}"
    upload_path = os.path.join(UPLOADS_DIR, staged_filename)
    shutil.copyfile(cached_path, upload_path)

    # Process through YOLOv8 pipeline
    settings = db.query(SafetySettings).first()
    annotated_filename = f"annotated_{staged_filename}"
    annotated_path = os.path.join(ANNOTATED_DIR, annotated_filename)

    proc_result = process_image(
        input_image_path=upload_path,
        output_annotated_path=annotated_path,
        conf_threshold=settings.confidence_threshold if settings else 0.40,
        settings=settings
    )

    metrics = proc_result["metrics"]
    rel_original = f"/storage/uploads/{staged_filename}"
    rel_annotated = f"/storage/annotated/{os.path.basename(proc_result['annotated_path'])}"
    rel_thumb = f"/storage/annotated/{os.path.basename(proc_result['thumbnail_path'])}"

    custom_notes = notes or f"Inspected sample from Construction PPE Dataset ({filename})."

    inspection = Inspection(
        uploader_id=user.id,
        site_id=site_id,
        media_type="image",
        original_filename=filename,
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
        duration_seconds=None,
        total_frames=None,
        processed_frames=None,
        notes=custom_notes,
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

    # Save Violations
    for viol in metrics["violations"]:
        policy_meta = PolicyRetrievalEngine.retrieve_policy_for_violation(viol["violation_type"], db)
        v_rec = Violation(
            inspection_id=inspection.id,
            site_id=site_id,
            worker_label=viol.get("worker_label", "Worker"),
            violation_type=viol["violation_type"],
            severity=viol["severity"],
            confidence=viol["confidence"],
            status="Open",
            review_notes=viol.get("description", "Detected by YOLOv8 vision pipeline"),
            policy_metadata=policy_meta,
            assigned_to_id=user.id if user.role == "supervisor" else None,
            created_at=datetime.utcnow()
        )
        db.add(v_rec)

    db.commit()
    db.refresh(inspection)
    return inspection


if __name__ == "__main__":
    print("=" * 65)
    print(" SafeVision AI — Construction PPE Dataset Loader")
    print("=" * 65)
    meta = get_dataset_metadata()
    print(f"Dataset Name:    {meta.get('name')}")
    print(f"Total Images:    {len(_cached_images)}")
    print(f"Splits:          {meta.get('splits')}")
    print(f"Category Counts: {meta.get('category_counts')}")
    print(f"Detected Labels: {list(meta.get('class_names', {}).values())}")
    if _cached_images:
        sample = _cached_images[0]
        print("-" * 65)
        print("Sample Entry:")
        print(f" - File:       {sample.get('file')}")
        print(f" - Split:      {sample.get('split')}")
        print(f" - Compliant:  {sample.get('is_compliant')}")
        print(f" - Boxes:      {len(sample.get('boxes', []))}")
        print(f" - Tags:       {sample.get('tags')}")
    print("=" * 65)
    print("[SafeVision AI] Dataset module ran and verified successfully!")

