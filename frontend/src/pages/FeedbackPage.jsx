import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Star, RefreshCw, ExternalLink, Sparkles } from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import api from '../api/client';

const TYPE_COLORS = {
  'Positive Feedback': 'text-green-700',
  'Negative Feedback': 'text-orange-700',
  Suggestions: 'text-blue-700',
  Complaints: 'text-red-700',
};

function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function FeedbackPage() {
  const [reviews, setReviews] = useState([]);
  const [insights, setInsights] = useState(null);
  const [filter, setFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [hasGoogleLink, setHasGoogleLink] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [geminiLoading, setGeminiLoading] = useState(false);
  const [geminiAnalysis, setGeminiAnalysis] = useState(null);
  const [geminiError, setGeminiError] = useState('');
  const [error, setError] = useState('');

  const loadFeedback = useCallback(() => {
    const params = {};
    if (filter) params.feedback_type = filter;
    if (sourceFilter) params.source = sourceFilter;
    Promise.all([
      api.get('/feedback', { params }),
      api.get('/feedback/insights'),
      api.get('/businesses/me').catch(() => null),
    ])
      .then(([revRes, insRes, bizRes]) => {
        setReviews(revRes.data);
        setInsights(insRes.data);
        setHasGoogleLink(Boolean(bizRes?.data?.google_place_id));
      })
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, [filter, sourceFilter]);

  useEffect(() => {
    loadFeedback();
  }, [loadFeedback]);

  const handleSyncGoogle = async () => {
    setSyncing(true);
    setSyncNotice('');
    try {
      const { data } = await api.post('/businesses/me/google-sync');
      setSyncNotice(
        `Synced ${data.synced_reviews} Google review(s): ${data.new_reviews_imported} imported, ${data.new_complaints_created} complaint(s) created.`,
      );
      loadFeedback();
    } catch (err) {
      setSyncNotice(err.response?.data?.detail || 'Could not sync Google reviews.');
    } finally {
      setSyncing(false);
    }
  };

  const handleGeminiAnalysis = async () => {
    setGeminiLoading(true);
    setGeminiError('');
    try {
      const { data } = await api.post('/feedback/ai-analysis');
      setGeminiAnalysis(data);
    } catch (err) {
      setGeminiError(err.response?.data?.detail || 'Could not complete Gemini feedback analysis.');
    } finally {
      setGeminiLoading(false);
    }
  };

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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={geminiLoading}
            onClick={handleGeminiAnalysis}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
          >
            <Sparkles size={14} />
            {geminiLoading ? 'Analyzing...' : 'Gemini Deep Analysis'}
          </button>
          {hasGoogleLink ? (
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncGoogle}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
            >
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing...' : 'Sync Google Reviews'}
            </button>
          ) : (
            <Link
              to="/dashboard/profile"
              className="px-3 py-2 border border-indigo-200 bg-indigo-50 text-indigo-700 rounded-lg text-sm font-medium hover:bg-indigo-100"
            >
              Link Google Reviews
            </Link>
          )}
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Sources</option>
            <option value="qr">QR Reviews</option>
            <option value="google">Google Reviews</option>
          </select>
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
      </div>

      {syncNotice && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 px-4 py-3 rounded-xl text-sm">
          {syncNotice}
        </div>
      )}

      {geminiError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm">
          {geminiError}
        </div>
      )}

      {geminiAnalysis && (
        <div className="bg-white rounded-xl border border-indigo-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-600" />
              Gemini Feedback Intelligence
            </h3>
            <span className="text-xs text-gray-500">Tailored for LocalBiz AI</span>
          </div>

          {geminiAnalysis.executive_summary?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">Executive Summary</p>
              <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
                {geminiAnalysis.executive_summary.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-gray-100">
            <div>
              <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">Recurring Problems</p>
              {geminiAnalysis.recurring_issues?.length ? (
                <div className="space-y-2.5">
                  {geminiAnalysis.recurring_issues.map((ri, idx) => (
                    <div key={idx} className="p-3 bg-gray-50 rounded-lg border border-gray-200 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-gray-900">{ri.issue}</span>
                        <span className="text-orange-700 font-medium">{ri.severity} · {ri.frequency}</span>
                      </div>
                      <p className="text-gray-600">Fix: {ri.recommended_fix}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-500">No recurring problems detected.</p>
              )}
            </div>

            <div className="space-y-4">
              {geminiAnalysis.top_strengths?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">Top Customer Strengths</p>
                  <div className="space-y-2">
                    {geminiAnalysis.top_strengths.map((ts, idx) => (
                      <div key={idx} className="p-2.5 bg-green-50/60 border border-green-100 rounded-lg text-xs">
                        <p className="font-semibold text-green-900">{ts.strength}</p>
                        <p className="text-green-800 mt-0.5">{ts.evidence}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {geminiAnalysis.action_plan?.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-2">Recommended Action Plan</p>
                  <ol className="list-decimal pl-5 space-y-1 text-xs text-gray-700">
                    {geminiAnalysis.action_plan.map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {insights && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
              <h3 className="font-semibold text-gray-800">AI Summary</h3>
              <ul className="space-y-2 text-sm text-gray-600 list-disc pl-5">
                {insights.summary.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
              {insights.appreciated_features?.length > 0 && (
                <div className="pt-3 border-t border-gray-100">
                  <p className="text-xs font-semibold text-gray-700 mb-1.5">Most Appreciated Features</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                    {insights.appreciated_features.map((f) => (
                      <span key={f.feature}>
                        {f.feature} ({f.mentions})
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-800 mb-3">Feedback Breakdown</h3>
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#234b3c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {insights.satisfaction_trend?.length > 1 && (
            <div className="bg-white rounded-xl border border-gray-200 p-5">
              <h3 className="font-semibold text-gray-800 mb-3">Customer Satisfaction Trend (Avg Rating Over Time)</h3>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={insights.satisfaction_trend}>
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis domain={[1, 5]} />
                    <Tooltip />
                    <Line type="monotone" dataKey="avg_rating" stroke="#234b3c" strokeWidth={2} name="Avg Rating" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}

      <div className="bg-white rounded-xl border border-gray-200 divide-y">
        {reviews.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No feedback matches this filter.</p>
        ) : (
          reviews.map((r) => {
            const authorUrl = safeHttpUrl(r.author_uri);
            const authorPhoto = safeHttpUrl(r.author_photo_uri);
            const reviewUrl = safeHttpUrl(r.review_uri);
            const isGoogle = r.source === 'google';

            return (
              <div key={r.id} className="p-5 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    {authorPhoto && (
                      <img src={authorPhoto} alt={r.customer_name || 'Reviewer'} className="w-6 h-6 rounded-full object-cover" />
                    )}
                    {authorUrl ? (
                      <a
                        href={authorUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {r.customer_name || 'Google Reviewer'}
                      </a>
                    ) : (
                      <span className="font-medium text-gray-800">{r.customer_name || 'Customer'}</span>
                    )}
                    <span className="text-gray-300">·</span>
                    <span className="flex items-center gap-1 text-xs text-gray-600 tabular-nums">
                      <Star size={13} className="text-yellow-500 fill-yellow-500" />
                      {r.rating}/5
                    </span>
                    {isGoogle ? (
                      <>
                        <span className="text-gray-300">·</span>
                        <span className="text-xs font-medium text-indigo-600">Google Maps</span>
                      </>
                    ) : r.focus_area ? (
                      <>
                        <span className="text-gray-300">·</span>
                        <span className="text-xs text-gray-500">{r.focus_area}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className={`font-semibold ${TYPE_COLORS[r.feedback_type] || 'text-gray-700'}`}>
                      {r.feedback_type}
                    </span>
                    <span className="text-gray-300">·</span>
                    <span className="text-gray-500">{r.sentiment}</span>
                    <span className="text-gray-300">·</span>
                    <span className="text-gray-400 tabular-nums">
                      {r.relative_time || new Date(r.created_at).toLocaleDateString()}
                    </span>
                    {reviewUrl && (
                      <a
                        href={reviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline ml-1"
                      >
                        View <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-sm text-gray-700">{r.content}</p>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
