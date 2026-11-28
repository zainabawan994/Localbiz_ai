import base64
import io
import uuid
import qrcode
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from supabase import create_client

from app.database import get_db
from app.config import get_settings
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.models import Business, BusinessCategory, BusinessImage, BusinessQRCode
from app.businesses.schemas import (
    CategoryResponse,
    BusinessCreate,
    BusinessUpdate,
    BusinessResponse,
    BusinessImageResponse,
    QRCodeResponse,
)

router = APIRouter(prefix="/api/businesses", tags=["businesses"])


def _generate_qr_png(url: str) -> bytes:
    img = qrcode.make(url)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


async def get_owner_business(user: User, db: AsyncSession) -> Business:
    result = await db.execute(select(Business).where(Business.owner_id == user.id))
    biz = result.scalar_one_or_none()
    if not biz:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business profile not found")
    return biz


@router.get("/categories", response_model=list[CategoryResponse])
async def list_categories(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(BusinessCategory).order_by(BusinessCategory.name))
    return result.scalars().all()


@router.post("", response_model=BusinessResponse, status_code=status.HTTP_201_CREATED)
async def create_business(
    body: BusinessCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    existing = await db.execute(select(Business).where(Business.owner_id == user.id))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Business profile already exists")

    cat = await db.get(BusinessCategory, body.category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")

    biz = Business(owner_id=user.id, **body.model_dump())
    db.add(biz)
    await db.flush()

    qr_url = f"{get_settings().frontend_url.rstrip('/')}/biz/{biz.id}"
    db.add(BusinessQRCode(business_id=biz.id, qr_url=qr_url))

    await db.commit()
    await db.refresh(biz)
    return biz


@router.get("/me", response_model=BusinessResponse)
async def get_my_business(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await get_owner_business(user, db)


@router.put("/me", response_model=BusinessResponse)
async def update_my_business(
    body: BusinessUpdate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    updates = body.model_dump(exclude_unset=True)
    if "category_id" in updates:
        cat = await db.get(BusinessCategory, updates["category_id"])
        if not cat:
            raise HTTPException(status_code=404, detail="Category not found")

    for k, v in updates.items():
        setattr(biz, k, v)

    await db.commit()
    await db.refresh(biz)
    return biz


@router.post("/me/images", response_model=BusinessImageResponse, status_code=status.HTTP_201_CREATED)
async def upload_business_image(
    file: UploadFile = File(...),
    is_logo: bool = Query(False),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    settings = get_settings()
    if not settings.supabase_url or not settings.supabase_service_key:
        raise HTTPException(status_code=500, detail="Supabase storage is not configured")

    content = await file.read()
    ext = (file.filename or "img.png").rsplit(".", 1)[-1]
    path = f"{biz.id}/{uuid.uuid4()}.{ext}"

    sb = create_client(settings.supabase_url, settings.supabase_service_key)
    sb.storage.from_("business-images").upload(
        path, content, {"content-type": file.content_type or "image/png"}
    )
    public_url = sb.storage.from_("business-images").get_public_url(path)

    if is_logo:
        biz.logo_url = public_url

    img = BusinessImage(business_id=biz.id, image_url=public_url, sort_order=len(biz.images))
    db.add(img)
    await db.commit()
    await db.refresh(img)
    return img


@router.get("/me/qr", response_model=QRCodeResponse)
async def get_my_qr(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    qr_url = biz.qr_code.qr_url if biz.qr_code else f"{get_settings().frontend_url.rstrip('/')}/biz/{biz.id}"
    if not biz.qr_code:
        db.add(BusinessQRCode(business_id=biz.id, qr_url=qr_url))
        await db.commit()

    png_bytes = _generate_qr_png(qr_url)
    b64 = base64.b64encode(png_bytes).decode("ascii")
    return QRCodeResponse(business_id=biz.id, qr_url=qr_url, qr_base64=f"data:image/png;base64,{b64}")


@router.get("/me/qr/download")
async def download_my_qr(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    qr_url = biz.qr_code.qr_url if biz.qr_code else f"{get_settings().frontend_url.rstrip('/')}/biz/{biz.id}"
    png_bytes = _generate_qr_png(qr_url)
    return StreamingResponse(
        io.BytesIO(png_bytes),
        media_type="image/png",
        headers={"Content-Disposition": f'attachment; filename="{biz.name}-qr.png"'},
    )
