import math
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.businesses.models import Business
from app.feedback.models import Review
from app.complaints.models import Complaint, ComplaintCategory
from app.notifications.models import Notification
from app.partnerships.models import Partnership
from app.ai.classifiers import classify_feedback
from app.public.schemas import (
    PublicBusinessResponse,
    PublicReviewItem,
    RecommendedPartnerItem,
    DiscoverBusinessItem,
    ReviewSubmitRequest,
)

router = APIRouter(prefix="/api/public", tags=["public"])


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


@router.get("/discover", response_model=list[DiscoverBusinessItem])
async def discover_businesses(
    q: str | None = Query(None),
    category_id: str | None = Query(None),
    lat: float | None = Query(None),
    lng: float | None = Query(None),
    max_km: float | None = Query(None),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Business)
    if category_id:
        stmt = stmt.where(Business.category_id == category_id)
    if q:
        like = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Business.name.ilike(like), Business.description.ilike(like), Business.address.ilike(like))
        )

    businesses = (await db.execute(stmt)).scalars().all()
    if not businesses:
        return []

    stats_rows = (
        await db.execute(select(Review.business_id, func.count(Review.id), func.avg(Review.rating)).group_by(Review.business_id))
    ).all()
    stats_map = {bid: (cnt, float(avg or 0.0)) for bid, cnt, avg in stats_rows}

    items: list[DiscoverBusinessItem] = []
    for b in businesses:
        cnt, avg = stats_map.get(b.id, (0, 0.0))
        dist = None
        if lat is not None and lng is not None and b.latitude is not None and b.longitude is not None:
            dist = _haversine_km(lat, lng, b.latitude, b.longitude)
            if max_km is not None and dist > max_km:
                continue

        items.append(
            DiscoverBusinessItem(
                id=b.id,
                name=b.name,
                description=b.description,
                address=b.address,
                logo_url=b.logo_url,
                category_id=b.category_id,
                category_name=b.category.name if b.category else None,
                avg_rating=round(avg, 2),
                review_count=cnt,
                distance_km=dist,
            )
        )

    if lat is not None and lng is not None:
        items.sort(key=lambda x: (x.distance_km is None, x.distance_km or 0.0, -x.avg_rating))
    else:
        items.sort(key=lambda x: (-x.avg_rating, -x.review_count))
    return items


@router.get("/business/{business_id}", response_model=PublicBusinessResponse)
async def get_public_business(business_id: str, db: AsyncSession = Depends(get_db)):
    biz = await db.get(Business, business_id)
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")

    stats = await db.execute(
        select(func.count(Review.id), func.avg(Review.rating)).where(Review.business_id == biz.id)
    )
    count, avg = stats.one()

    reviews_res = await db.execute(
        select(Review)
        .where(Review.business_id == biz.id)
        .order_by(Review.created_at.desc())
        .limit(10)
    )
    recent = reviews_res.scalars().all()

    partners_res = await db.execute(
        select(Partnership).where(
            Partnership.status == "Active",
            or_(Partnership.requester_id == biz.id, Partnership.recipient_id == biz.id),
        )
    )
    recommended: list[RecommendedPartnerItem] = []
    for p in partners_res.scalars().all():
        other = p.recipient if p.requester_id == biz.id else p.requester
        if other:
            recommended.append(
                RecommendedPartnerItem(
                    id=other.id,
                    name=other.name,
                    category_name=other.category.name if other.category else None,
                    address=other.address,
                    logo_url=other.logo_url,
                )
            )

    return PublicBusinessResponse(
        id=biz.id,
        name=biz.name,
        description=biz.description,
        address=biz.address,
        phone=biz.phone,
        opening_hours=biz.opening_hours,
        logo_url=biz.logo_url,
        category=biz.category,
        images=biz.images,
        avg_rating=round(float(avg or 0.0), 2),
        review_count=count or 0,
        recent_reviews=recent,
        recommended_partners=recommended,
    )


@router.post("/business/{business_id}/reviews", response_model=PublicReviewItem, status_code=status.HTTP_201_CREATED)
async def submit_review(
    business_id: str,
    body: ReviewSubmitRequest,
    db: AsyncSession = Depends(get_db),
):
    biz = await db.get(Business, business_id)
    if not biz:
        raise HTTPException(status_code=404, detail="Business not found")

    ai_result = classify_feedback(body.content, body.rating)

    review = Review(
        business_id=biz.id,
        rating=body.rating,
        content=body.content.strip(),
        feedback_type=ai_result["feedback_type"],
        sentiment=ai_result["sentiment"],
        customer_name=body.customer_name.strip() if body.customer_name else None,
    )
    db.add(review)
    await db.flush()

    if ai_result["complaint_category"]:
        cat_res = await db.execute(
            select(ComplaintCategory).where(ComplaintCategory.name == ai_result["complaint_category"])
        )
        cat = cat_res.scalar_one_or_none()
        if not cat:
            cat_res = await db.execute(select(ComplaintCategory).limit(1))
            cat = cat_res.scalar_one()

        complaint = Complaint(
            review_id=review.id,
            business_id=biz.id,
            category_id=cat.id,
            description=review.content,
            severity=ai_result["severity"] or "Low",
            severity_reason=ai_result["severity_reason"],
            status="New",
        )
        db.add(complaint)

        if complaint.severity in ("High", "Critical"):
            db.add(
                Notification(
                    user_id=biz.owner_id,
                    title=f"{complaint.severity} Complaint Received",
                    message=f"[{cat.name}] {review.content[:140]}",
                )
            )

    await db.commit()
    await db.refresh(review)
    return review
