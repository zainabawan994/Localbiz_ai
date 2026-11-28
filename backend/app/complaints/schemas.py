from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class ComplaintCategoryResponse(BaseModel):
    id: UUID
    group_name: str
    name: str

    class Config:
        from_attributes = True


class ComplaintResponse(BaseModel):
    id: UUID
    review_id: UUID
    business_id: UUID
    category_id: UUID
    category: ComplaintCategoryResponse | None = None
    description: str
    severity: str
    severity_reason: str | None = None
    status: str
    assigned_to: str | None = None
    resolution_notes: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None

    class Config:
        from_attributes = True


class ComplaintUpdate(BaseModel):
    severity: str | None = None
    status: str | None = None
    assigned_to: str | None = None
    resolution_notes: str | None = None
