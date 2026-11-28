from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, or_, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.models import Business
from app.businesses.router import get_owner_business
from app.notifications.models import Notification
from app.partnerships.models import Partnership
from app.partnerships.schemas import (
    PartnershipRequestCreate,
    PartnershipRespond,
    PartnershipStatusUpdate,
    PartnershipResponse,
)

router = APIRouter(prefix="/api/partnerships", tags=["partnerships"])


def _to_response(p: Partnership, my_biz_id) -> PartnershipResponse:
    return PartnershipResponse(
        id=p.id,
        requester_id=p.requester_id,
        recipient_id=p.recipient_id,
        requester_name=p.requester.name if p.requester else "",
        recipient_name=p.recipient.name if p.recipient else "",
        status=p.status,
        reward_terms=p.reward_terms,
        is_incoming=(p.recipient_id == my_biz_id),
        created_at=p.created_at,
    )


@router.get("", response_model=list[PartnershipResponse])
async def list_partnerships(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    res = await db.execute(
        select(Partnership)
        .where(or_(Partnership.requester_id == biz.id, Partnership.recipient_id == biz.id))
        .order_by(Partnership.created_at.desc())
    )
    return [_to_response(p, biz.id) for p in res.scalars().all()]


@router.post("/request", response_model=PartnershipResponse, status_code=status.HTTP_201_CREATED)
async def send_partnership_request(
    body: PartnershipRequestCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    if body.recipient_id == biz.id:
        raise HTTPException(status_code=400, detail="Cannot partner with your own business")

    recipient = await db.get(Business, body.recipient_id)
    if not recipient:
        raise HTTPException(status_code=404, detail="Target business not found")

    existing = await db.execute(
        select(Partnership).where(
            or_(
                and_(Partnership.requester_id == biz.id, Partnership.recipient_id == body.recipient_id),
                and_(Partnership.requester_id == body.recipient_id, Partnership.recipient_id == biz.id),
            ),
            Partnership.status.in_(["Pending", "Active", "Accepted"]),
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="An active or pending partnership already exists")

    p = Partnership(
        requester_id=biz.id,
        recipient_id=body.recipient_id,
        status="Pending",
        reward_terms=body.reward_terms,
    )
    db.add(p)
    db.add(
        Notification(
            user_id=recipient.owner_id,
            title="New Partnership Request",
            message=f"{biz.name} wants to establish a business partnership with you.",
        )
    )
    await db.commit()
    await db.refresh(p)
    return _to_response(p, biz.id)


@router.put("/{partnership_id}/respond", response_model=PartnershipResponse)
async def respond_partnership(
    partnership_id: str,
    body: PartnershipRespond,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    p = await db.get(Partnership, partnership_id)
    if not p or p.recipient_id != biz.id:
        raise HTTPException(status_code=404, detail="Partnership request not found")
    if p.status != "Pending":
        raise HTTPException(status_code=400, detail="Request already responded to")

    p.status = "Active" if body.accept else "Rejected"
    db.add(
        Notification(
            user_id=p.requester.owner_id,
            title=f"Partnership {'Accepted' if body.accept else 'Rejected'}",
            message=f"{biz.name} {'accepted' if body.accept else 'rejected'} your partnership request.",
        )
    )
    await db.commit()
    await db.refresh(p)
    return _to_response(p, biz.id)


@router.put("/{partnership_id}/status", response_model=PartnershipResponse)
async def update_partnership_status(
    partnership_id: str,
    body: PartnershipStatusUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    p = await db.get(Partnership, partnership_id)
    if not p or (p.requester_id != biz.id and p.recipient_id != biz.id):
        raise HTTPException(status_code=404, detail="Partnership not found")
    if body.status not in {"Active", "Suspended", "Terminated"}:
        raise HTTPException(status_code=400, detail="Invalid status")

    p.status = body.status
    await db.commit()
    await db.refresh(p)
    return _to_response(p, biz.id)
