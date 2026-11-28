from pydantic import BaseModel, Field
from uuid import UUID
from datetime import datetime
from app.businesses.schemas import CategoryResponse, BusinessImageResponse


class PublicReviewItem(BaseModel):
    id: UUID
    rating: int
    content: str
    feedback_type: str
    sentiment: str
    customer_name: str | None = None
    created_at: datetime

    class Config:
        from_attributes = True


class RecommendedPartnerItem(BaseModel):
    id: UUID
    name: str
    category_name: str | None = None
    address: str | None = None
    logo_url: str | None = None


class PublicBusinessResponse(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    address: str | None = None
    phone: str | None = None
    opening_hours: str | None = None
    logo_url: str | None = None
    category: CategoryResponse | None = None
    images: list[BusinessImageResponse] = []
    avg_rating: float = 0.0
    review_count: int = 0
    recent_reviews: list[PublicReviewItem] = []
    recommended_partners: list[RecommendedPartnerItem] = []


class DiscoverBusinessItem(BaseModel):
    id: UUID
    name: str
    description: str | None = None
    address: str | None = None
    logo_url: str | None = None
    category_id: UUID
    category_name: str | None = None
    avg_rating: float = 0.0
    review_count: int = 0
    distance_km: float | None = None


class ReviewSubmitRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    content: str = Field(min_length=3, max_length=2000)
    customer_name: str | None = Field(default=None, max_length=120)
