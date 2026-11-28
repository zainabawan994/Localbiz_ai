from pydantic import BaseModel, Field
from uuid import UUID


class BudgetCreate(BaseModel):
    total_budget: float = Field(gt=0)
    month: int = Field(ge=1, le=12)
    year: int = Field(ge=2020, le=2100)


class BudgetResponse(BaseModel):
    id: UUID
    business_id: UUID
    total_budget: float
    month: int
    year: int

    class Config:
        from_attributes = True


class BudgetStatusResponse(BaseModel):
    total_budget: float
    spent: float
    remaining: float
    utilization_pct: float
    month: int
    year: int
