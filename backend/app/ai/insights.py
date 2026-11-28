def generate_financial_insights(
    current_income: float,
    current_expenses: float,
    prev_income: float,
    prev_expenses: float,
    expense_by_category: list[dict],
    budget_limit: float | None,
) -> list[str]:
    """Rule-based interpretation of computed financial metrics. Never invents missing data."""
    insights: list[str] = []

    if current_income == 0 and current_expenses == 0:
        return ["No income or expenses recorded for the current month yet."]

    net = current_income - current_expenses
    if net > 0:
        insights.append(f"You have a net profit of {net:,.2f} this month.")
    elif net < 0:
        insights.append(f"Expenses exceed income by {abs(net):,.2f} this month.")

    if prev_expenses > 0:
        diff_pct = ((current_expenses - prev_expenses) / prev_expenses) * 100
        if diff_pct >= 10:
            insights.append(f"Monthly expenses are {diff_pct:.0f}% higher than last month.")
        elif diff_pct <= -10:
            insights.append(f"Monthly expenses decreased by {abs(diff_pct):.0f}% compared to last month.")

    if prev_income > 0 and current_income > prev_income * 1.1:
        inc_pct = ((current_income - prev_income) / prev_income) * 100
        insights.append(f"Income grew by {inc_pct:.0f}% compared to last month.")

    if expense_by_category:
        top = max(expense_by_category, key=lambda x: x["total"])
        insights.append(f"Highest spending category this month: {top['category']} ({top['total']:,.2f}).")

    if budget_limit and budget_limit > 0:
        util = (current_expenses / budget_limit) * 100
        if util >= 100:
            insights.append(f"Budget exceeded: you have spent {util:.0f}% of your monthly budget.")
        elif util >= 80:
            insights.append(f"You are close to your monthly budget limit ({util:.0f}% used).")

    return insights
