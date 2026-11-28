from datetime import date
from fastapi import APIRouter, Depends, status
from sqlalchemy import select, func, extract
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.router import get_owner_business
from app.budgets.models import Budget
from app.budgets.schemas import BudgetCreate, BudgetResponse, BudgetStatusResponse
from app.financials.models import Expense

router = APIRouter(prefix="/api/budgets", tags=["budgets"])


@router.post("", response_model=BudgetResponse, status_code=status.HTTP_201_CREATED)
async def upsert_budget(
    body: BudgetCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    res = await db.execute(
        select(Budget).where(
            Budget.business_id == biz.id,
            Budget.month == body.month,
            Budget.year == body.year,
        )
    )
    budget = res.scalar_one_or_none()
    if budget:
        budget.total_budget = body.total_budget
    else:
        budget = Budget(business_id=biz.id, **body.model_dump())
        db.add(budget)

    await db.commit()
    await db.refresh(budget)
    return budget


@router.get("/current", response_model=BudgetStatusResponse | None)
async def get_current_budget(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    today = date.today()
    res = await db.execute(
        select(Budget).where(
            Budget.business_id == biz.id,
            Budget.month == today.month,
            Budget.year == today.year,
        )
    )
    budget = res.scalar_one_or_none()
    if not budget:
        return None

    spent_res = await db.execute(
        select(func.coalesce(func.sum(Expense.amount), 0.0)).where(
            Expense.business_id == biz.id,
            extract("month", Expense.record_date) == today.month,
            extract("year", Expense.record_date) == today.year,
        )
    )
    spent = float(spent_res.scalar_one())
    remaining = budget.total_budget - spent
    util = round((spent / budget.total_budget) * 100, 1) if budget.total_budget > 0 else 0.0

    return BudgetStatusResponse(
        total_budget=budget.total_budget,
        spent=round(spent, 2),
        remaining=round(remaining, 2),
        utilization_pct=util,
        month=today.month,
        year=today.year,
    )


@router.get("/history", response_model=list[BudgetResponse])
async def list_budget_history(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    res = await db.execute(
        select(Budget).where(Budget.business_id == biz.id).order_by(Budget.year.desc(), Budget.month.desc())
    )
    return res.scalars().all()
