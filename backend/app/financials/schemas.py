from pydantic import BaseModel, Field
from uuid import UUID
from datetime import date


class ExpenseCategoryResponse(BaseModel):
    id: UUID
    name: str

    class Config:
        from_attributes = True


class IncomeCreate(BaseModel):
    amount: float = Field(gt=0)
    category: str = Field(default="Sales", max_length=100)
    description: str | None = None
    record_date: date = Field(default_factory=date.today)


class IncomeResponse(BaseModel):
    id: UUID
    business_id: UUID
    amount: float
    category: str
    description: str | None = None
    record_date: date

    class Config:
        from_attributes = True


class ExpenseCreate(BaseModel):
    amount: float = Field(gt=0)
    category_id: UUID
    description: str | None = None
    record_date: date = Field(default_factory=date.today)


class ExpenseResponse(BaseModel):
    id: UUID
    business_id: UUID
    category_id: UUID
    category: ExpenseCategoryResponse | None = None
    amount: float
    description: str | None = None
    record_date: date

    class Config:
        from_attributes = True


class FinancialSummaryResponse(BaseModel):
    total_income: float
    total_expenses: float
    net_profit: float
    current_month_income: float
    current_month_expenses: float
    prev_month_income: float
    prev_month_expenses: float
    expense_breakdown: list[dict]
    monthly_trends: list[dict]
    ai_insights: list[str]
