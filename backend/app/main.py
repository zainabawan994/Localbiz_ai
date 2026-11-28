from contextlib import asynccontextmanager
from datetime import date
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, func, extract, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import engine, Base, async_session, get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.auth.router import router as auth_router
from app.businesses.router import router as businesses_router, get_owner_business
from app.businesses.models import BusinessCategory
from app.public.router import router as public_router
from app.feedback.router import router as feedback_router
from app.feedback.models import Review
from app.complaints.router import router as complaints_router
from app.complaints.models import Complaint, ComplaintCategory
from app.notifications.router import router as notifications_router
from app.financials.router import router as financials_router
from app.financials.models import Income, Expense, ExpenseCategory
from app.budgets.router import router as budgets_router
from app.budgets.models import Budget
from app.partnerships.router import router as partnerships_router
from app.partnerships.models import Partnership
from app.referrals.router import router as referrals_router
from app.referrals.models import Referral

# Import all models so Base.metadata knows about them
from app.auth import models as _auth_models  # noqa: F401
from app.businesses import models as _biz_models  # noqa: F401
from app.feedback import models as _fb_models  # noqa: F401
from app.complaints import models as _comp_models  # noqa: F401
from app.notifications import models as _notif_models  # noqa: F401
from app.financials import models as _fin_models  # noqa: F401
from app.budgets import models as _bud_models  # noqa: F401
from app.partnerships import models as _part_models  # noqa: F401
from app.referrals import models as _ref_models  # noqa: F401

settings = get_settings()

SEED_BUSINESS_CATEGORIES = [
    ("Restaurant", "restaurant"),
    ("Coffee Shop", "coffee-shop"),
    ("Grocery", "grocery"),
    ("Clothing", "clothing"),
    ("Electronics", "electronics"),
    ("Bakery", "bakery"),
    ("Salon", "salon"),
    ("Bookstore", "bookstore"),
    ("Other", "other"),
]

SEED_COMPLAINT_CATEGORIES = [
    ("Business", "Product quality"),
    ("Business", "Pricing issues"),
    ("Business", "Billing problems"),
    ("Business", "Product availability"),
    ("Logistics", "Late deliveries"),
    ("Logistics", "Missing orders"),
    ("Logistics", "Packaging problems"),
    ("Logistics", "Delivery delays"),
    ("Behavior", "Rude staff behavior"),
    ("Behavior", "Poor customer service"),
    ("Behavior", "Unprofessional communication"),
    ("Behavior", "Staff attitude"),
]

SEED_EXPENSE_CATEGORIES = [
    "Rent",
    "Utilities",
    "Salaries",
    "Inventory",
    "Transportation",
    "Maintenance",
    "Marketing",
    "Other",
]


async def _seed_defaults():
    async with async_session() as db:
        if not (await db.execute(select(BusinessCategory).limit(1))).scalar_one_or_none():
            for name, slug in SEED_BUSINESS_CATEGORIES:
                db.add(BusinessCategory(name=name, slug=slug))

        if not (await db.execute(select(ComplaintCategory).limit(1))).scalar_one_or_none():
            for group_name, name in SEED_COMPLAINT_CATEGORIES:
                db.add(ComplaintCategory(group_name=group_name, name=name))

        if not (await db.execute(select(ExpenseCategory).limit(1))).scalar_one_or_none():
            for name in SEED_EXPENSE_CATEGORIES:
                db.add(ExpenseCategory(name=name))

        await db.commit()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await _seed_defaults()
    yield


app = FastAPI(title="LocalBiz AI", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(businesses_router)
app.include_router(public_router)
app.include_router(feedback_router)
app.include_router(complaints_router)
app.include_router(notifications_router)
app.include_router(financials_router)
app.include_router(budgets_router)
app.include_router(partnerships_router)
app.include_router(referrals_router)


@app.get("/api/dashboard/overview")
async def dashboard_overview(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    today = date.today()

    rev_count, avg_rating = (
        await db.execute(select(func.count(Review.id), func.avg(Review.rating)).where(Review.business_id == biz.id))
    ).one()

    total_complaints = (
        await db.execute(select(func.count(Complaint.id)).where(Complaint.business_id == biz.id))
    ).scalar_one()

    critical_complaints = (
        await db.execute(
            select(func.count(Complaint.id)).where(
                Complaint.business_id == biz.id,
                Complaint.severity == "Critical",
                Complaint.status.notin_(["Resolved", "Closed"]),
            )
        )
    ).scalar_one()

    monthly_income = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(Income.amount), 0.0)).where(
                    Income.business_id == biz.id,
                    extract("month", Income.record_date) == today.month,
                    extract("year", Income.record_date) == today.year,
                )
            )
        ).scalar_one()
    )

    monthly_expenses = float(
        (
            await db.execute(
                select(func.coalesce(func.sum(Expense.amount), 0.0)).where(
                    Expense.business_id == biz.id,
                    extract("month", Expense.record_date) == today.month,
                    extract("year", Expense.record_date) == today.year,
                )
            )
        ).scalar_one()
    )

    budget = (
        await db.execute(
            select(Budget).where(
                Budget.business_id == biz.id,
                Budget.month == today.month,
                Budget.year == today.year,
            )
        )
    ).scalar_one_or_none()

    remaining_budget = round(budget.total_budget - monthly_expenses, 2) if budget else None

    active_partnerships = (
        await db.execute(
            select(func.count(Partnership.id)).where(
                Partnership.status == "Active",
                or_(Partnership.requester_id == biz.id, Partnership.recipient_id == biz.id),
            )
        )
    ).scalar_one()

    total_referrals = (
        await db.execute(
            select(func.count(Referral.id)).where(
                or_(Referral.referring_business_id == biz.id, Referral.receiving_business_id == biz.id)
            )
        )
    ).scalar_one()

    return {
        "business_name": biz.name,
        "total_reviews": rev_count or 0,
        "avg_rating": round(float(avg_rating or 0.0), 2),
        "total_complaints": total_complaints or 0,
        "critical_complaints": critical_complaints or 0,
        "monthly_income": round(monthly_income, 2),
        "monthly_expenses": round(monthly_expenses, 2),
        "net_profit": round(monthly_income - monthly_expenses, 2),
        "remaining_budget": remaining_budget,
        "active_partnerships": active_partnerships or 0,
        "total_referrals": total_referrals or 0,
    }


@app.get("/api/health")
async def health():
    return {"status": "ok"}
