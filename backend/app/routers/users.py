from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import User, Site
from app.schemas import UserRead, UserCreate, UserUpdate, SiteRead, SiteCreate
from app.security import get_current_user, require_admin, get_password_hash

router = APIRouter(prefix="/api/users", tags=["User Management"])

@router.get("", response_model=List[UserRead])
def list_users(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    return db.query(User).order_by(User.created_at.desc()).all()

@router.post("", response_model=UserRead)
def create_user(
    user_in: UserCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    existing = db.query(User).filter(User.email == user_in.email).first()
    if existing:
        raise HTTPException(status_code=400, detail="User with this email already exists")

    if user_in.assigned_site_id:
        site = db.query(Site).filter(Site.id == user_in.assigned_site_id).first()
        if not site:
            raise HTTPException(status_code=400, detail="Assigned site not found")

    new_user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        hashed_password=get_password_hash(user_in.password),
        role=user_in.role.lower(),
        assigned_site_id=user_in.assigned_site_id,
        is_active=True
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.patch("/{user_id}", response_model=UserRead)
def update_user(
    user_id: int,
    user_update: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user_update.full_name is not None:
        user.full_name = user_update.full_name
    if user_update.role is not None:
        user.role = user_update.role.lower()
    if user_update.assigned_site_id is not None:
        user.assigned_site_id = user_update.assigned_site_id
    if user_update.is_active is not None:
        user.is_active = user_update.is_active
    if user_update.password:
        user.hashed_password = get_password_hash(user_update.password)

    db.commit()
    db.refresh(user)
    return user

@router.delete("/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    if current_user.id == user_id:
        raise HTTPException(status_code=400, detail="Cannot delete your own administrative account")

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(user)
    db.commit()
    return {"message": "User deleted successfully"}

# Sites endpoints
@router.get("/sites/all", response_model=List[SiteRead])
def list_sites(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return db.query(Site).order_by(Site.name.asc()).all()

@router.post("/sites/create", response_model=SiteRead)
def create_site(
    site_in: SiteCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    existing = db.query(Site).filter(Site.name == site_in.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Site with this name already exists")

    site = Site(
        name=site_in.name,
        location=site_in.location,
        description=site_in.description
    )
    db.add(site)
    db.commit()
    db.refresh(site)
    return site
