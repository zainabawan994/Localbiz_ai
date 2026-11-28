import { useEffect, useState } from 'react';
import api from '../api/client';

export default function BudgetPage() {
  const now = new Date();
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [totalBudget, setTotalBudget] = useState('');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = () => {
    Promise.all([api.get('/budgets/current'), api.get('/budgets/history')])
      .then(([curRes, histRes]) => {
        setStatus(curRes.data);
        setHistory(histRes.data);
      })
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  };

  useEffect(load, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaved('');
    try {
      await api.post('/budgets', {
        total_budget: parseFloat(totalBudget),
        month: Number(month),
        year: Number(year),
      });
      setSaved('Monthly budget saved.');
      setTotalBudget('');
      load();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to save budget');
    }
  };

  const pct = status ? Math.min(status.utilization_pct, 100) : 0;
  const barColor = status?.utilization_pct >= 100 ? 'bg-red-600' : status?.utilization_pct >= 80 ? 'bg-amber-500' : 'bg-indigo-600';

  return (
    <div className="max-w-2xl space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Budget Planning</h2>

      {error && <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg text-sm">{error}</div>}
      {saved && <div className="bg-green-50 border border-green-200 text-green-800 p-3 rounded-lg text-sm">{saved}</div>}

      {status && (
        <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-gray-800">Current Month ({status.month}/{status.year})</h3>
            <span className="text-sm font-semibold text-gray-700">{status.utilization_pct}% used</span>
          </div>
          <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden">
            <div className={`h-3 ${barColor} transition-all`} style={{ width: `${pct}%` }} />
          </div>
          <div className="grid grid-cols-3 gap-4 text-sm pt-2">
            <div>
              <p className="text-gray-500">Budget</p>
              <p className="font-bold text-gray-800">{status.total_budget.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-gray-500">Spent</p>
              <p className="font-bold text-red-600">{status.spent.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-gray-500">Remaining</p>
              <p className={`font-bold ${status.remaining >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                {status.remaining.toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h3 className="font-semibold text-gray-800">Set Monthly Budget</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Month</label>
            <input type="number" min={1} max={12} required value={month} onChange={(e) => setMonth(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Year</label>
            <input type="number" min={2020} max={2100} required value={year} onChange={(e) => setYear(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Budget Amount</label>
            <input type="number" step="0.01" min="1" required value={totalBudget} onChange={(e) => setTotalBudget(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" placeholder="100000" />
          </div>
        </div>
        <button type="submit" className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700">
          Save Budget
        </button>
      </form>

      {history.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Budget History</h3>
          <div className="divide-y text-sm">
            {history.map((b) => (
              <div key={b.id} className="py-2 flex justify-between">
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
