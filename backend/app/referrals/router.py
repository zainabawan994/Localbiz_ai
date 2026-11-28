from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.router import get_owner_business
from app.partnerships.models import Partnership
from app.notifications.models import Notification
from app.referrals.models import Referral
from app.referrals.schemas import (
    ReferralCreate,
    ReferralVerify,
    ReferralResponse,
    ReferralSummaryResponse,
)

router = APIRouter(prefix="/api/referrals", tags=["referrals"])


def _to_response(r: Referral, my_biz_id) -> ReferralResponse:
    return ReferralResponse(
        id=r.id,
        partnership_id=r.partnership_id,
        referring_business_id=r.referring_business_id,
        receiving_business_id=r.receiving_business_id,
        referring_business_name=r.referring_business.name if r.referring_business else "",
        receiving_business_name=r.receiving_business.name if r.receiving_business else "",
        customer_name=r.customer_name,
        notes=r.notes,
        transaction_amount=r.transaction_amount,
        status=r.status,
        confirmation_notes=r.confirmation_notes,
        referral_date=r.referral_date,
        confirmed_at=r.confirmed_at,
        is_incoming=(r.receiving_business_id == my_biz_id),
    )


@router.post("", response_model=ReferralResponse, status_code=status.HTTP_201_CREATED)
async def create_referral(
    body: ReferralCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    p = await db.get(Partnership, body.partnership_id)
    if not p or p.status != "Active" or (p.requester_id != biz.id and p.recipient_id != biz.id):
        raise HTTPException(status_code=400, detail="Active partnership required to refer customers")

    receiving_biz = p.recipient if p.requester_id == biz.id else p.requester
    r = Referral(
        partnership_id=p.id,
        referring_business_id=biz.id,
        receiving_business_id=receiving_biz.id,
        customer_name=body.customer_name,
        notes=body.notes,
        transaction_amount=body.transaction_amount,
        status="Pending Business Confirmation",
    )
    db.add(r)
    db.add(
        Notification(
            user_id=receiving_biz.owner_id,
            title="New Customer Referral",
            message=f"{biz.name} referred a customer ({body.customer_name or 'Guest'}) to you.",
        )
    )
    await db.commit()
    await db.refresh(r)
    return _to_response(r, biz.id)


@router.get("", response_model=list[ReferralResponse])
async def list_referrals(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    res = await db.execute(
        select(Referral)
        .where(or_(Referral.referring_business_id == biz.id, Referral.receiving_business_id == biz.id))
        .order_by(Referral.referral_date.desc())
    )
    return [_to_response(r, biz.id) for r in res.scalars().all()]


@router.put("/{referral_id}/verify", response_model=ReferralResponse)
async def verify_referral(
    referral_id: str,
    body: ReferralVerify,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    r = await db.get(Referral, referral_id)
    if not r or r.receiving_business_id != biz.id:
        raise HTTPException(status_code=404, detail="Incoming referral not found")

    r.status = "Confirmed" if body.confirm else "Disputed"
    if body.transaction_amount is not None:
        r.transaction_amount = body.transaction_amount
    if body.confirmation_notes is not None:
        r.confirmation_notes = body.confirmation_notes
    r.confirmed_at = datetime.utcnow()

    db.add(
        Notification(
            user_id=r.referring_business.owner_id,
            title=f"Referral {r.status}",
            message=f"{biz.name} marked your referral as {r.status}.",
        )
    )
    await db.commit()
    await db.refresh(r)
    return _to_response(r, biz.id)


@router.get("/summary", response_model=ReferralSummaryResponse)
async def get_referral_summary(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    res = await db.execute(
        select(Referral).where(
            or_(Referral.referring_business_id == biz.id, Referral.receiving_business_id == biz.id)
        )
    )
    all_refs = res.scalars().all()

    sent = [r for r in all_refs if r.referring_business_id == biz.id]
    received = [r for r in all_refs if r.receiving_business_id == biz.id]
    confirmed = sum(1 for r in all_refs if r.status == "Confirmed")
    disputed = sum(1 for r in all_refs if r.status == "Disputed")
    pending = sum(1 for r in all_refs if r.status in ("Pending Business Confirmation", "Customer Reported"))

    weekly: dict[tuple[str, str], dict] = {}
    for r in all_refs:
        iso_year, iso_week, _ = r.referral_date.isocalendar()
        week_label = f"{iso_year}-W{iso_week:02d}"
        partner = r.receiving_business.name if r.referring_business_id == biz.id else r.referring_business.name
        key = (week_label, partner)
        row = weekly.setdefault(
            key,
            {"week": week_label, "partner": partner, "sent": 0, "received": 0, "confirmed": 0, "total_amount": 0.0},
        )
        if r.referring_business_id == biz.id:
            row["sent"] += 1
        else:
            row["received"] += 1
        if r.status == "Confirmed":
            row["confirmed"] += 1
            row["total_amount"] += r.transaction_amount or 0.0

    statements = sorted(weekly.values(), key=lambda x: x["week"], reverse=True)
    return ReferralSummaryResponse(
        total_sent=len(sent),
        total_received=len(received),
        confirmed=confirmed,
        disputed=disputed,
        pending=pending,
        weekly_statements=statements,
    )
