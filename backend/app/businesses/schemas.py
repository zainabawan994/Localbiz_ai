from pydantic import BaseModel
from uuid import UUID
from datetime import datetime


class CategoryResponse(BaseModel):
    id: UUID
    name: str
    slug: str

    class Config:
        from_attributes = True


class BusinessImageResponse(BaseModel):
    id: UUID
    image_url: str
    sort_order: int

    class Config:
        from_attributes = True


class BusinessCreate(BaseModel):
    name: str
    category_id: UUID
    description: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    phone: str | None = None
    opening_hours: str | None = None


class BusinessUpdate(BaseModel):
    name: str | None = None
    category_id: UUID | None = None
    description: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    phone: str | None = None
    opening_hours: str | None = None


class BusinessResponse(BaseModel):
    id: UUID
    owner_id: UUID
    category_id: UUID
    category: CategoryResponse | None = None
    name: str
    description: str | None = None
    address: str | None = None
    latitude: float | None = None
    longitude: float | None = None
    phone: str | None = None
    opening_hours: str | None = None
    logo_url: str | None = None
    images: list[BusinessImageResponse] = []
    created_at: datetime

    class Config:
        from_attributes = True


class QRCodeResponse(BaseModel):
    business_id: UUID
    qr_url: str
    qr_base64: str
