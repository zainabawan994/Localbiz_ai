from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class ReviewResponse(BaseModel):
    id: UUID
    business_id: UUID
    rating: int
    content: str
    feedback_type: str
    sentiment: str
    customer_name: str | None = None
    created_at: datetime

    class Config:
        from_attributes = True


class FeedbackInsightsResponse(BaseModel):
    total_reviews: int
    avg_rating: float
    by_type: dict[str, int]
    by_sentiment: dict[str, int]
    top_complaints: list[dict]
    summary: list[str]
