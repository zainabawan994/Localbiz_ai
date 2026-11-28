import uuid
from datetime import datetime
from sqlalchemy import String, Text, Float, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


class Referral(Base):
    __tablename__ = "referrals"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    partnership_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("partnerships.id", ondelete="CASCADE"), index=True)
    referring_business_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("businesses.id", ondelete="CASCADE"), index=True)
    receiving_business_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("businesses.id", ondelete="CASCADE"), index=True)
    customer_name: Mapped[str | None] = mapped_column(String(120), default=None)
    notes: Mapped[str | None] = mapped_column(Text, default=None)
    transaction_amount: Mapped[float | None] = mapped_column(Float, default=None)
    status: Mapped[str] = mapped_column(String(40), default="Pending Business Confirmation")
    confirmation_notes: Mapped[str | None] = mapped_column(Text, default=None)
    referral_date: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    confirmed_at: Mapped[datetime | None] = mapped_column(DateTime, default=None)

    referring_business: Mapped["Business"] = relationship(foreign_keys=[referring_business_id], lazy="joined")
    receiving_business: Mapped["Business"] = relationship(foreign_keys=[receiving_business_id], lazy="joined")
