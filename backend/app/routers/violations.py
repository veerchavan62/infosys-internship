from datetime import datetime
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Violation, Inspection, Site, User
from app.schemas import ViolationRead, ViolationUpdate
from app.security import get_current_user, require_supervisor_or_admin
from app.policy_engine import PolicyRetrievalEngine

router = APIRouter(prefix="/api/violations", tags=["Safety Violations"])

@router.get("", response_model=List[ViolationRead])
def list_violations(
    site_id: Optional[int] = None,
    violation_type: Optional[str] = None,
    severity: Optional[str] = None,
    status_filter: Optional[str] = None,
    search: Optional[str] = None,
    skip: int = 0,
    limit: int = 150,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    query = db.query(Violation)

    if current_user.role == "supervisor" and current_user.assigned_site_id:
        query = query.filter(Violation.site_id == current_user.assigned_site_id)
    elif site_id:
        query = query.filter(Violation.site_id == site_id)

    if violation_type:
        query = query.filter(Violation.violation_type == violation_type)
    if severity:
        query = query.filter(Violation.severity == severity.lower())
    if status_filter:
        query = query.filter(Violation.status == status_filter)
    if search:
        query = query.filter(
            (Violation.worker_label.ilike(f"%{search}%")) |
            (Violation.review_notes.ilike(f"%{search}%"))
        )

    violations = query.order_by(Violation.created_at.desc()).offset(skip).limit(limit).all()

    # Enrich with policy metadata from Document Knowledge Base if missing
    PolicyRetrievalEngine.enrich_inspection_violations(violations, db)

    sites = {s.id: s.name for s in db.query(Site).all()}
    for v in violations:
        v.site_name = sites.get(v.site_id, "Unknown Site")

    return violations

@router.get("/{violation_id}", response_model=ViolationRead)
def get_violation(
    violation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    violation = db.query(Violation).filter(Violation.id == violation_id).first()
    if not violation:
        raise HTTPException(status_code=404, detail="Violation record not found")

    if current_user.role == "supervisor" and current_user.assigned_site_id and current_user.assigned_site_id != violation.site_id:
        raise HTTPException(status_code=403, detail="Access denied to violations outside assigned site")

    # Enrich with latest knowledge base policy
    if not violation.policy_metadata:
        PolicyRetrievalEngine.enrich_inspection_violations([violation], db)

    site = db.query(Site).filter(Site.id == violation.site_id).first()
    violation.site_name = site.name if site else "Unknown Site"
    return violation

@router.post("/{violation_id}/retrieve-policy")
def retrieve_violation_policy(
    violation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Re-queries the Document Knowledge Base for the latest matched safety policy and corrective action."""
    violation = db.query(Violation).filter(Violation.id == violation_id).first()
    if not violation:
        raise HTTPException(status_code=404, detail="Violation record not found")

    policy_meta = PolicyRetrievalEngine.retrieve_policy_for_violation(violation.violation_type, db)
    violation.policy_metadata = policy_meta
    db.commit()
    db.refresh(violation)
    return policy_meta

@router.patch("/{violation_id}", response_model=ViolationRead)
def update_violation(
    violation_id: int,
    update_data: ViolationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_supervisor_or_admin)
):
    violation = db.query(Violation).filter(Violation.id == violation_id).first()
    if not violation:
        raise HTTPException(status_code=404, detail="Violation record not found")

    if current_user.role == "supervisor" and current_user.assigned_site_id and current_user.assigned_site_id != violation.site_id:
        raise HTTPException(status_code=403, detail="Supervisors can only modify violations for their site")

    if update_data.status is not None:
        violation.status = update_data.status
        if update_data.status == "Resolved":
            violation.resolved_at = datetime.utcnow()
        else:
            violation.resolved_at = None

    if update_data.review_notes is not None:
        violation.review_notes = update_data.review_notes

    if update_data.severity is not None:
        violation.severity = update_data.severity.lower()

    if update_data.assigned_to_id is not None:
        violation.assigned_to_id = update_data.assigned_to_id

    db.commit()
    db.refresh(violation)

    site = db.query(Site).filter(Site.id == violation.site_id).first()
    violation.site_name = site.name if site else "Unknown Site"
    return violation
