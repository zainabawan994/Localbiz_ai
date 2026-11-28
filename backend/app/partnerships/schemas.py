from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class PartnerBusinessSummary(BaseModel):
    id: UUID
    name: str
    address: str | None = None
    logo_url: str | None = None
    category_name: str | None = None


class PartnershipRequestCreate(BaseModel):
    recipient_id: UUID
    reward_terms: str | None = None


class PartnershipRespond(BaseModel):
    accept: bool


class PartnershipStatusUpdate(BaseModel):
    status: str  # Active, Suspended, Terminated


class PartnershipResponse(BaseModel):
    id: UUID
    requester_id: UUID
    recipient_id: UUID
    requester_name: str
    recipient_name: str
    status: str
    reward_terms: str | None = None
    is_incoming: bool = False
    created_at: datetime
