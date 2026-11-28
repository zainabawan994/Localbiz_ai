import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../api/client';

export default function DashboardOverview() {
  const [data, setData] = useState(null);
  const [needsProfile, setNeedsProfile] = useState(false);

  useEffect(() => {
    api
      .get('/dashboard/overview')
      .then((res) => setData(res.data))
      .catch((err) => {
        if (err.response?.status === 404) setNeedsProfile(true);
      });
  }, []);

  if (needsProfile) {
    return (
      <div className="bg-white rounded-xl border border-gray-200 p-8 max-w-lg">
        <h2 className="text-xl font-bold text-gray-800 mb-2">Welcome to LocalBiz AI</h2>
        <p className="text-sm text-gray-600 mb-5">
          Create your business profile to generate your QR code, collect customer reviews, and track finances.
        </p>
        <Link
          to="/dashboard/profile"
          className="inline-block px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
        >
          Create Business Profile
        </Link>
      </div>
    );
  }

  if (!data) return <p className="text-gray-500">Loading dashboard...</p>;

  const cards = [
    { label: 'Total Reviews', value: data.total_reviews, color: 'text-indigo-600' },
    { label: 'Average Rating', value: `${data.avg_rating} / 5`, color: 'text-yellow-600' },
    { label: 'Total Complaints', value: data.total_complaints, color: 'text-orange-600' },
    { label: 'Critical Open', value: data.critical_complaints, color: 'text-red-600' },
    { label: 'Monthly Income', value: data.monthly_income.toLocaleString(), color: 'text-green-600' },
    { label: 'Monthly Expenses', value: data.monthly_expenses.toLocaleString(), color: 'text-red-600' },
    {
      label: 'Monthly Profit / Loss',
      value: data.net_profit.toLocaleString(),
      color: data.net_profit >= 0 ? 'text-indigo-600' : 'text-red-600',
    },
    {
      label: 'Remaining Budget',
      value: data.remaining_budget !== null ? data.remaining_budget.toLocaleString() : 'Not set',
      color: 'text-gray-800',
    },
    { label: 'Active Partnerships', value: data.active_partnerships ?? 0, color: 'text-indigo-600' },
    { label: 'Total Referrals', value: data.total_referrals ?? 0, color: 'text-green-600' },
  ];

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">{data.business_name} — Overview</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {cards.map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
            <p className={`text-2xl font-bold mt-2 ${color}`}>{value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
