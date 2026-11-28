import { useEffect, useState, useCallback } from 'react';
import api from '../api/client';

export default function BudgetPage() {
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState([]);
  const [categoryLimits, setCategoryLimits] = useState({});
  const [totalBudget, setTotalBudget] = useState('');
  const [month, setMonth] = useState(() => new Date().getMonth() + 1);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = useCallback(() => {
    Promise.all([
      api.get('/budgets/current'),
      api.get('/budgets/history'),
      api.get('/financials/expense-categories/mine'),
    ])
      .then(([curRes, histRes, catRes]) => {
        setStatus(curRes.data);
        setHistory(histRes.data);
        setExpenseCategories(catRes.data || []);
        if (curRes.data) {
          setTotalBudget((prev) => (prev === '' ? String(curRes.data.total_budget) : prev));
          const map = {};
          for (const cs of curRes.data.category_statuses || []) {
            map[cs.category_id] = String(cs.limit_amount);
          }
          setCategoryLimits(map);
        }
      })
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaved('');
    try {
      const limitsPayload = Object.entries(categoryLimits)
        .filter(([, val]) => Number(val) > 0)
        .map(([category_id, val]) => ({ category_id, limit_amount: parseFloat(val) }));

      await api.post('/budgets', {
        total_budget: parseFloat(totalBudget),
        month: Number(month),
        year: Number(year),
        category_limits: limitsPayload,
      });
      setSaved('Monthly budget and category limits saved.');
      load();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save budget');
    }
  };

  const pct = status ? Math.min(status.utilization_pct, 100) : 0;
  const threshold = status?.alert_threshold ?? 80;
  const barColor =
    status?.utilization_pct >= 100
      ? 'bg-red-600'
      : status?.utilization_pct >= threshold
        ? 'bg-amber-500'
        : 'bg-indigo-600';

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Budget Planning</h2>

      {error && <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg text-sm">{error}</div>}
      {saved && <div className="bg-green-50 border border-green-200 text-green-800 p-3 rounded-lg text-sm">{saved}</div>}

      {status && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-gray-800">Current Month ({status.month}/{status.year})</h3>
            <span className="text-sm font-semibold text-gray-700 tabular-nums">{status.utilization_pct}% used</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
            <div className={`h-3 ${barColor} transition-all`} style={{ width: `${pct}%` }} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-sm pt-1">
            <div>
              <p className="text-gray-500">Budget</p>
              <p className="font-bold text-gray-800 tabular-nums">{status.total_budget.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-gray-500">Spent</p>
              <p className="font-bold text-red-600 tabular-nums">{status.spent.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-gray-500">Remaining</p>
              <p className={`font-bold tabular-nums ${status.remaining >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {status.remaining.toLocaleString()}
              </p>
            </div>
          </div>

          {status.category_statuses?.length > 0 && (
            <div className="pt-4 border-t border-gray-100 space-y-3">
              <h4 className="text-sm font-semibold text-gray-700">Category-Wise Spending Limits</h4>
              {status.category_statuses.map((cs) => {
                const cPct = Math.min(cs.utilization_pct, 100);
                const cBar =
                  cs.utilization_pct >= 100
                    ? 'bg-red-600'
                    : cs.utilization_pct >= threshold
                      ? 'bg-amber-500'
                      : 'bg-indigo-600';
                return (
                  <div key={cs.category_id} className="space-y-1">
                    <div className="flex justify-between text-xs text-gray-600">
                      <span className="font-medium text-gray-800">{cs.category_name}</span>
                      <span className="tabular-nums">
                        {cs.spent.toLocaleString()} / {cs.limit_amount.toLocaleString()} ({cs.utilization_pct}%)
                      </span>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                      <div className={`h-2 ${cBar}`} style={{ width: `${cPct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
        <h3 className="font-semibold text-gray-800">Set Monthly Budget & Category Limits</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Month</label>
            <input
              type="number"
              min={1}
              max={12}
              required
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Year</label>
            <input
              type="number"
              min={2020}
              max={2100}
              required
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Total Monthly Budget</label>
            <input
              type="number"
              step="0.01"
              min="1"
              required
              value={totalBudget}
              onChange={(e) => setTotalBudget(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="100000"
            />
          </div>
        </div>

        {expenseCategories.length > 0 && (
          <div className="pt-3 border-t border-gray-100 space-y-3">
            <p className="text-xs font-medium text-gray-600">Optional Category Spending Limits</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {expenseCategories.map((cat) => (
                <div key={cat.id} className="flex items-center justify-between gap-3">
                  <label className="text-sm text-gray-700 truncate">{cat.name}</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={categoryLimits[cat.id] || ''}
                    onChange={(e) =>
                      setCategoryLimits((prev) => ({ ...prev, [cat.id]: e.target.value }))
                    }
                    className="w-32 border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm text-right tabular-nums"
                    placeholder="No limit"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
          Save Budget
        </button>
      </form>

      {history.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Budget History</h3>
          <div className="divide-y text-sm">
            {history.map((b) => (
              <div key={b.id} className="py-2 flex justify-between tabular-nums">
                <span className="text-gray-600">{b.month}/{b.year}</span>
                <span className="font-medium text-gray-800">{b.total_budget.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
