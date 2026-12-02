import os
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas import InspectionDetailRead
from app.security import get_current_user, require_supervisor_or_admin
from app.dataset import (
    get_dataset_metadata,
    list_dataset_images,
    get_dataset_image_entry,
    ensure_dataset_image_local,
    inspect_dataset_image
)

router = APIRouter(prefix="/api/dataset", tags=["Construction PPE Dataset"])

class DatasetInspectRequest(BaseModel):
    filename: str
    site_id: int
    notes: Optional[str] = None

@router.get("/meta")
def get_metadata():
    """Returns dataset overview, category counts, splits, and class definitions."""
    return get_dataset_metadata()

@router.get("/images")
def get_images(
    category: str = Query("all", description="all, compliant, no_helmet, no_boots, no_gloves, multi_worker"),
    split: str = Query("all", description="all, test, train, val"),
    search: Optional[str] = Query(None, description="Search by filename or tag"),
    limit: int = Query(24, ge=1, le=100),
    offset: int = Query(0, ge=0)
):
    """Returns a paginated list of real construction PPE images from construction-ppe.ndjson."""
    return list_dataset_images(
        category=category,
        split=split,
        search=search,
        limit=limit,
        offset=offset
    )

@router.get("/image/{filename}")
def serve_image(filename: str):
    """
    Serves the dataset image directly, caching locally from the CDN on first access.
    """
    try:
        local_path = ensure_dataset_image_local(filename)
        return FileResponse(
            local_path,
            media_type="image/jpeg",
            filename=filename
        )
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to retrieve image: {str(e)}")

@router.post("/inspect", response_model=InspectionDetailRead)
def run_dataset_inspection(
    payload: DatasetInspectRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_supervisor_or_admin)
):
    """
    Directly triggers YOLOv8 neural inspection on a real image from construction-ppe.ndjson.
    Records inspection, detections, and violations in the database.
    """
    try:
        inspection = inspect_dataset_image(
            filename=payload.filename,
            site_id=payload.site_id,
            user=current_user,
            db=db,
            notes=payload.notes
        )
        return inspection
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to inspect dataset image: {str(e)}")
