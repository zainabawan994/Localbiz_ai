from fastapi import APIRouter, Depends, Query
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.router import get_owner_business
from app.feedback.models import Review
from app.feedback.schemas import ReviewResponse, FeedbackInsightsResponse
from app.complaints.models import Complaint, ComplaintCategory

router = APIRouter(prefix="/api/feedback", tags=["feedback"])


@router.get("", response_model=list[ReviewResponse])
async def list_feedback(
    feedback_type: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    q = select(Review).where(Review.business_id == biz.id).order_by(Review.created_at.desc())
    if feedback_type:
        q = q.where(Review.feedback_type == feedback_type)
    result = await db.execute(q)
    return result.scalars().all()


@router.get("/insights", response_model=FeedbackInsightsResponse)
async def get_feedback_insights(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)

    reviews_res = await db.execute(select(Review).where(Review.business_id == biz.id))
    reviews = reviews_res.scalars().all()

    total = len(reviews)
    avg_rating = round(sum(r.rating for r in reviews) / total, 2) if total else 0.0

    by_type: dict[str, int] = {}
    by_sentiment: dict[str, int] = {}
    for r in reviews:
        by_type[r.feedback_type] = by_type.get(r.feedback_type, 0) + 1
        by_sentiment[r.sentiment] = by_sentiment.get(r.sentiment, 0) + 1

    comp_res = await db.execute(
        select(ComplaintCategory.name, func.count(Complaint.id))
        .join(Complaint, Complaint.category_id == ComplaintCategory.id)
        .where(Complaint.business_id == biz.id)
        .group_by(ComplaintCategory.name)
        .order_by(func.count(Complaint.id).desc())
        .limit(5)
    )
    top_complaints = [{"category": name, "count": cnt} for name, cnt in comp_res.all()]

    summary = []
    if total == 0:
        summary.append("No customer feedback recorded yet. Share your QR code to start collecting reviews.")
    else:
        pos = by_sentiment.get("Positive", 0)
        summary.append(f"{round(pos * 100 / total)}% of your {total} reviews have positive sentiment (avg {avg_rating}/5).")
        if top_complaints:
            top = top_complaints[0]
            summary.append(f"Most recurring issue: {top['category']} ({top['count']} report(s)).")
        sugg = by_type.get("Suggestions", 0)
        if sugg:
            summary.append(f"Customers left {sugg} actionable suggestion(s) for improvement.")

    return FeedbackInsightsResponse(
        total_reviews=total,
        avg_rating=avg_rating,
        by_type=by_type,
        by_sentiment=by_sentiment,
        top_complaints=top_complaints,
        summary=summary,
    )
