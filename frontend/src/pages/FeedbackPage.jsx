import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import api from '../api/client';

const TYPE_COLORS = {
  'Positive Feedback': 'bg-green-50 text-green-700',
  'Negative Feedback': 'bg-orange-50 text-orange-700',
  Suggestions: 'bg-blue-50 text-blue-700',
  Complaints: 'bg-red-50 text-red-700',
};

export default function FeedbackPage() {
  const [reviews, setReviews] = useState([]);
  const [insights, setInsights] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/feedback', { params: filter ? { feedback_type: filter } : {} }),
      api.get('/feedback/insights'),
    ])
      .then(([revRes, insRes]) => {
        setReviews(revRes.data);
        setInsights(insRes.data);
      })
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, [filter]);

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  const chartData = insights
    ? Object.entries(insights.by_type).map(([name, count]) => ({ name, count }))
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Customer Feedback & AI Insights</h2>
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">All Types</option>
          <option value="Positive Feedback">Positive Feedback</option>
          <option value="Suggestions">Suggestions</option>
          <option value="Negative Feedback">Negative Feedback</option>
          <option value="Complaints">Complaints</option>
        </select>
      </div>

      {insights && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
            <h3 className="font-semibold text-gray-800">AI Summary</h3>
            <ul className="space-y-2 text-sm text-gray-600 list-disc pl-5">
              {insights.summary.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-800 mb-3">Feedback Breakdown</h3>
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 divide-y">
        {reviews.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No feedback matches this filter.</p>
        ) : (
          reviews.map((r) => (
            <div key={r.id} className="p-5 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-gray-800 text-sm">{r.customer_name || 'Customer'}</span>
                  <span className="flex items-center gap-1 text-xs text-gray-600">
                    <Star size={13} className="text-yellow-500 fill-yellow-500" />
                    {r.rating}/5
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className={`px-2.5 py-0.5 rounded-full font-medium ${TYPE_COLORS[r.feedback_type] || 'bg-gray-100'}`}>
                    {r.feedback_type}
                  </span>
                  <span className="text-gray-400">{new Date(r.created_at).toLocaleDateString()}</span>
                </div>
              </div>
              <p className="text-sm text-gray-700">{r.content}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
