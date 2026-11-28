from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, func, extract
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth.models import User
from app.auth.dependencies import get_current_user
from app.businesses.router import get_owner_business
from app.financials.models import Income, Expense, ExpenseCategory
from app.financials.schemas import (
    ExpenseCategoryResponse,
    IncomeCreate,
    IncomeResponse,
    ExpenseCreate,
    ExpenseResponse,
    FinancialSummaryResponse,
)
from app.budgets.models import Budget
from app.notifications.models import Notification
from app.ai.insights import generate_financial_insights

router = APIRouter(prefix="/api", tags=["financials"])


@router.get("/financials/expense-categories", response_model=list[ExpenseCategoryResponse])
async def list_expense_categories(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(ExpenseCategory).order_by(ExpenseCategory.name))
    return res.scalars().all()


@router.post("/income", response_model=IncomeResponse, status_code=status.HTTP_201_CREATED)
async def create_income(
    body: IncomeCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    inc = Income(business_id=biz.id, **body.model_dump())
    db.add(inc)
    await db.commit()
    await db.refresh(inc)
    return inc


@router.get("/income", response_model=list[IncomeResponse])
async def list_income(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    q = select(Income).where(Income.business_id == biz.id).order_by(Income.record_date.desc())
    if start_date:
        q = q.where(Income.record_date >= start_date)
    if end_date:
        q = q.where(Income.record_date <= end_date)
    res = await db.execute(q)
    return res.scalars().all()


@router.post("/expenses", response_model=ExpenseResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    body: ExpenseCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    cat = await db.get(ExpenseCategory, body.category_id)
    if not cat:
        raise HTTPException(status_code=404, detail="Expense category not found")

    exp = Expense(business_id=biz.id, **body.model_dump())
    db.add(exp)
    await db.flush()

    # Check monthly budget threshold alert
    m, y = body.record_date.month, body.record_date.year
    b_res = await db.execute(
        select(Budget).where(Budget.business_id == biz.id, Budget.month == m, Budget.year == y)
    )
    budget = b_res.scalar_one_or_none()
    if budget and budget.total_budget > 0:
        spent_res = await db.execute(
            select(func.coalesce(func.sum(Expense.amount), 0.0)).where(
                Expense.business_id == biz.id,
                extract("month", Expense.record_date) == m,
                extract("year", Expense.record_date) == y,
            )
        )
        spent = float(spent_res.scalar_one())
        pct = (spent / budget.total_budget) * 100
        if pct >= 100:
            db.add(Notification(
                user_id=biz.owner_id,
                title="Monthly Budget Exceeded",
                message=f"You have spent {spent:,.2f} of your {budget.total_budget:,.2f} budget ({pct:.0f}%).",
            ))
        elif pct >= 80:
            db.add(Notification(
                user_id=biz.owner_id,
                title="Approaching Monthly Budget Limit",
                message=f"Budget utilization reached {pct:.0f}% ({spent:,.2f} / {budget.total_budget:,.2f}).",
            ))

    await db.commit()
    await db.refresh(exp)
    return exp


@router.get("/expenses", response_model=list[ExpenseResponse])
async def list_expenses(
    start_date: date | None = Query(None),
    end_date: date | None = Query(None),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)
    q = select(Expense).where(Expense.business_id == biz.id).order_by(Expense.record_date.desc())
    if start_date:
        q = q.where(Expense.record_date >= start_date)
    if end_date:
        q = q.where(Expense.record_date <= end_date)
    res = await db.execute(q)
    return res.scalars().all()


@router.get("/financials/summary", response_model=FinancialSummaryResponse)
async def get_financial_summary(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    biz = await get_owner_business(user, db)

    inc_res = await db.execute(select(Income).where(Income.business_id == biz.id))
    incomes = inc_res.scalars().all()
    exp_res = await db.execute(select(Expense).where(Expense.business_id == biz.id))
    expenses = exp_res.scalars().all()

    total_income = sum(i.amount for i in incomes)
    total_expenses = sum(e.amount for e in expenses)

    today = date.today()
    cur_m, cur_y = today.month, today.year
    prev_m, prev_y = (12, cur_y - 1) if cur_m == 1 else (cur_m - 1, cur_y)

    cur_inc = sum(i.amount for i in incomes if i.record_date.month == cur_m and i.record_date.year == cur_y)
    cur_exp = sum(e.amount for e in expenses if e.record_date.month == cur_m and e.record_date.year == cur_y)
    prev_inc = sum(i.amount for i in incomes if i.record_date.month == prev_m and i.record_date.year == prev_y)
    prev_exp = sum(e.amount for e in expenses if e.record_date.month == prev_m and e.record_date.year == prev_y)

    cat_totals: dict[str, float] = {}
    for e in expenses:
        if e.record_date.month == cur_m and e.record_date.year == cur_y:
            cname = e.category.name if e.category else "Other"
            cat_totals[cname] = cat_totals.get(cname, 0.0) + e.amount
    expense_breakdown = [{"category": k, "total": round(v, 2)} for k, v in cat_totals.items()]

    # Monthly trend (group by YYYY-MM)
    trend_map: dict[str, dict] = {}
    for i in incomes:
        key = i.record_date.strftime("%Y-%m")
        trend_map.setdefault(key, {"month": key, "income": 0.0, "expenses": 0.0})["income"] += i.amount
    for e in expenses:
        key = e.record_date.strftime("%Y-%m")
        trend_map.setdefault(key, {"month": key, "income": 0.0, "expenses": 0.0})["expenses"] += e.amount
    monthly_trends = [trend_map[k] for k in sorted(trend_map.keys())[-6:]]

    b_res = await db.execute(
        select(Budget).where(Budget.business_id == biz.id, Budget.month == cur_m, Budget.year == cur_y)
    )
    budget = b_res.scalar_one_or_none()

    ai_insights = generate_financial_insights(
        cur_inc, cur_exp, prev_inc, prev_exp, expense_breakdown, budget.total_budget if budget else None
    )

    return FinancialSummaryResponse(
        total_income=round(total_income, 2),
        total_expenses=round(total_expenses, 2),
        net_profit=round(total_income - total_expenses, 2),
        current_month_income=round(cur_inc, 2),
        current_month_expenses=round(cur_exp, 2),
        prev_month_income=round(prev_inc, 2),
        prev_month_expenses=round(prev_exp, 2),
        expense_breakdown=expense_breakdown,
        monthly_trends=monthly_trends,
        ai_insights=ai_insights,
    )
