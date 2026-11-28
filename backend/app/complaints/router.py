from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.router import get_owner_business
from app.complaints.models import Complaint, ComplaintCategory
from app.complaints.schemas import ComplaintResponse, ComplaintCategoryResponse, ComplaintUpdate

router = APIRouter(prefix="/api/complaints", tags=["complaints"])

VALID_SEVERITIES = {"Low", "High", "Critical"}
VALID_STATUSES = {"New", "Under Review", "In Progress", "Resolved", "Closed"}


@router.get("/categories", response_model=list[ComplaintCategoryResponse])
async def list_complaint_categories(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ComplaintCategory).order_by(ComplaintCategory.group_name, ComplaintCategory.name))
    return res.scalars().all()


@router.get("", response_model=list[ComplaintResponse])
async def list_complaints(
    status: str | None = Query(None),
    severity: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    q = select(Complaint).where(Complaint.business_id == biz.id).order_by(Complaint.created_at.desc())
    if status:
        q = q.where(Complaint.status == status)
    if severity:
        q = q.where(Complaint.severity == severity)
    res = await db.execute(q)
    return res.scalars().all()


@router.put("/{complaint_id}", response_model=ComplaintResponse)
async def update_complaint(
    complaint_id: str,
    body: ComplaintUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    comp = await db.get(Complaint, complaint_id)
    if not comp or comp.business_id != biz.id:
        raise HTTPException(status_code=404, detail="Complaint not found")

    if body.severity is not None:
        if body.severity not in VALID_SEVERITIES:
            raise HTTPException(status_code=400, detail="Invalid severity")
        comp.severity = body.severity

    if body.status is not None:
        if body.status not in VALID_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid status")
        comp.status = body.status
        if body.status in ("Resolved", "Closed") and comp.resolved_at is None:
            comp.resolved_at = datetime.utcnow()

    if body.assigned_to is not None:
        comp.assigned_to = body.assigned_to
    if body.resolution_notes is not None:
        comp.resolution_notes = body.resolution_notes

    await db.commit()
    await db.refresh(comp)
    return comp
