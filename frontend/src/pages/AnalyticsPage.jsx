import { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import api from '../api/client';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/analytics')
      .then((res) => setData(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  if (error) {
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">
        {error}
      </div>
    );
  }

  if (!data) {
    return <p className="text-gray-500">Loading business analytics...</p>;
  }

  const { kpis } = data;
  const kpiCards = [
    { label: 'Total Reviews', value: kpis.total_reviews },
    { label: 'Average Rating', value: `${kpis.avg_rating} / 5` },
    { label: 'Complaint Resolution', value: `${kpis.complaint_resolution_rate}%` },
    { label: 'Net Profit', value: kpis.net_profit.toLocaleString() },
    { label: 'Active Partnerships', value: kpis.active_partnerships },
    { label: 'Referral Conversion', value: `${kpis.referral_conversion_rate}%` },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-800">Business Analytics</h2>
        <p className="text-sm text-gray-500 mt-1">
          Combined performance across customer satisfaction, complaint resolution, financials, and partner referrals.
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-white rounded-xl border border-gray-200 p-4">
            <p className="text-xs text-gray-500">{c.label}</p>
            <p className="text-xl font-bold text-gray-900 mt-1 tabular-nums">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Star Rating Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.rating_distribution}>
                <XAxis dataKey="rating" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#4f46e5" name="Reviews" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Complaints by Workflow Status</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.complaint_by_status}>
                <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="count" fill="#ea580c" name="Complaints" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Monthly Profit & Cashflow Trend</h3>
          {data.financial_trend.length === 0 ? (
            <p className="text-sm text-gray-400">Record income and expenses to view financial trends.</p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.financial_trend}>
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="income" stroke="#16a34a" strokeWidth={2} name="Income" />
                  <Line type="monotone" dataKey="expenses" stroke="#dc2626" strokeWidth={2} name="Expenses" />
                  <Line type="monotone" dataKey="profit" stroke="#4f46e5" strokeWidth={2} name="Net Profit" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-800 mb-3">Most Appreciated Business Features</h3>
          {data.appreciated_features.length === 0 ? (
            <p className="text-sm text-gray-400">
              Positive customer reviews will highlight your top appreciated strengths here.
            </p>
          ) : (
            <div className="divide-y divide-gray-100">
              {data.appreciated_features.map((item) => (
                <div key={item.feature} className="py-3 flex items-center justify-between text-sm">
                  <span className="text-gray-800 font-medium">{item.feature}</span>
                  <span className="text-gray-500 tabular-nums">{item.mentions} mention(s)</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
