from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class ReferralCreate(BaseModel):
    partnership_id: UUID
    customer_name: str | None = None
    notes: str | None = None
    transaction_amount: float | None = None


class ReferralVerify(BaseModel):
    confirm: bool
    transaction_amount: float | None = None
    confirmation_notes: str | None = None


class ReferralResponse(BaseModel):
    id: UUID
    partnership_id: UUID
    referring_business_id: UUID
    receiving_business_id: UUID
    referring_business_name: str
    receiving_business_name: str
    customer_name: str | None = None
    notes: str | None = None
    transaction_amount: float | None = None
    status: str
    confirmation_notes: str | None = None
    referral_date: datetime
    confirmed_at: datetime | None = None
    is_incoming: bool = False


class ReferralSummaryResponse(BaseModel):
    total_sent: int
    total_received: int
    confirmed: int
    disputed: int
    pending: int
    weekly_statements: list[dict]
