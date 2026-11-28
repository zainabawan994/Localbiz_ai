import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../api/client';

export default function FinancialsPage() {
  const [summary, setSummary] = useState(null);
  const [advice, setAdvice] = useState(null);
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/financials/summary')
      .then((res) => setSummary(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  const askGeminiAdvisor = async () => {
    setAdviceLoading(true);
    setAdviceError('');
    try {
      const { data } = await api.post('/financials/ai-advice');
      setAdvice(data);
    } catch (err) {
      setAdviceError(err.response?.data?.detail || 'Could not generate Gemini financial advice.');
    } finally {
      setAdviceLoading(false);
    }
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  if (!summary) return <p className="text-gray-500">Loading financial summary...</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Profit & Loss Summary</h2>
        <button
          type="button"
          disabled={adviceLoading}
          onClick={askGeminiAdvisor}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          <Sparkles size={14} />
          {adviceLoading ? 'Analyzing Numbers...' : 'Ask Gemini Financial Advisor'}
        </button>
      </div>

      {adviceError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm">
          {adviceError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Total Income</p>
          <p className="text-2xl font-bold text-green-600 mt-1 tabular-nums">{summary.total_income.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Total Expenses</p>
          <p className="text-2xl font-bold text-red-600 mt-1 tabular-nums">{summary.total_expenses.toLocaleString()}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <p className="text-sm text-gray-500">Net Profit / Loss</p>
          <p className={`text-2xl font-bold mt-1 tabular-nums ${summary.net_profit >= 0 ? 'text-indigo-600' : 'text-red-600'}`}>
            {summary.net_profit.toLocaleString()}
          </p>
        </div>
      </div>

      {advice && (
        <div className="bg-white rounded-xl border border-indigo-200 p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-600" />
              Gemini Financial Advisor (Grounded in Recorded Figures)
            </h3>
          </div>
          <p className="text-sm font-medium text-gray-800 bg-indigo-50/60 border border-indigo-100 rounded-lg p-3">
            {advice.health_verdict}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div>
              <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-1.5">Key Observations</p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-gray-600">
                {advice.key_observations?.map((o, i) => <li key={i}>{o}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-1.5">Budget Risks</p>
              {advice.budget_risks?.length ? (
                <ul className="list-disc pl-4 space-y-1 text-xs text-orange-700">
                  {advice.budget_risks.map((r, i) => <li key={i}>{r}</li>)}
                </ul>
              ) : (
                <p className="text-xs text-gray-500">No immediate budget threshold risks detected.</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-1.5">Recommended Actions</p>
              <ul className="list-disc pl-4 space-y-1 text-xs text-gray-600">
                {advice.cost_saving_actions?.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-800 mb-3">Automated Financial Summary</h3>
        <ul className="list-disc pl-5 space-y-1.5 text-sm text-gray-600">
          {summary.ai_insights.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Monthly Income vs Expenses</h3>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary.monthly_trends}>
                <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="income" fill="#5f8f76" name="Income" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" fill="#b8562b" name="Expenses" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">This Month's Expense Breakdown</h3>
          {summary.expense_breakdown.length === 0 ? (
            <p className="text-sm text-gray-400">No expenses recorded this month.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={summary.expense_breakdown} layout="vertical">
                  <XAxis type="number" />
                  <YAxis dataKey="category" type="category" width={100} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="total" fill="#234b3c" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
