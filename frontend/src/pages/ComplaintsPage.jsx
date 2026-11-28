import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ExternalLink, Sparkles, Copy, Check } from 'lucide-react';
import api from '../api/client';

const SEVERITY_TEXT = {
  Low: 'text-gray-600',
  High: 'text-orange-700',
  Critical: 'text-red-700',
};

const STATUSES = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const SEVERITIES = ['Low', 'High', 'Critical'];

function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export default function ComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [categories, setCategories] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [hasGoogleLink, setHasGoogleLink] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState('');
  const [assistById, setAssistById] = useState({});
  const [assistLoadingId, setAssistLoadingId] = useState('');
  const [assistError, setAssistError] = useState('');
  const [copiedId, setCopiedId] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/complaints/categories/mine').then((res) => setCategories(res.data || [])).catch(() => {});
    api.get('/businesses/me').then((res) => setHasGoogleLink(Boolean(res.data?.google_place_id))).catch(() => {});
  }, []);

  const load = useCallback(() => {
    const params = {};
    if (statusFilter) params.status = statusFilter;
    if (severityFilter) params.severity = severityFilter;
    if (categoryFilter) params.category_id = categoryFilter;
    if (sourceFilter) params.source = sourceFilter;
    api
      .get('/complaints', { params })
      .then((res) => setComplaints(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, [statusFilter, severityFilter, categoryFilter, sourceFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSyncGoogle = async () => {
    setSyncing(true);
    setSyncNotice('');
    try {
      const { data } = await api.post('/businesses/me/google-sync');
      setSyncNotice(
        `Synced ${data.synced_reviews} Google review(s): ${data.new_complaints_created} new complaint(s) imported.`,
      );
      load();
    } catch (err) {
      setSyncNotice(err.response?.data?.detail || 'Could not sync Google reviews.');
    } finally {
      setSyncing(false);
    }
  };

  const updateField = async (id, patch) => {
    const { data } = await api.put(`/complaints/${id}`, patch);
    setComplaints((prev) => prev.map((c) => (c.id === id ? data : c)));
  };

  const handleAiAssist = async (id) => {
    setAssistLoadingId(id);
    setAssistError('');
    try {
      const { data } = await api.post(`/complaints/${id}/ai-assist`);
      setAssistById((prev) => ({ ...prev, [id]: data }));
    } catch (err) {
      setAssistError(err.response?.data?.detail || 'Could not generate AI resolution plan.');
    } finally {
      setAssistLoadingId('');
    }
  };

  const copyReply = (id, text) => {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 2000);
    }).catch(() => {});
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Complaints Management</h2>
        <div className="flex flex-wrap gap-2">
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
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Severities</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.group_name}: {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {syncNotice && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 px-4 py-3 rounded-xl text-sm">
          {syncNotice}
        </div>
      )}

      {assistError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm">
          {assistError}
        </div>
      )}

      <div className="space-y-4">
        {complaints.length === 0 ? (
          <div className="bg-white rounded-xl border p-6 text-sm text-gray-400">No complaints found.</div>
        ) : (
          complaints.map((c) => {
            const reviewUrl = safeHttpUrl(c.review_uri);
            const assist = assistById[c.id];
            return (
              <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-indigo-700">
                      {c.category?.group_name}: {c.category?.name}
                    </span>
                    <span className="text-gray-300">·</span>
                    <span className={`font-semibold ${SEVERITY_TEXT[c.severity] || 'text-gray-700'}`}>
                      {c.severity} Priority
                    </span>
                    <span className="text-gray-300">·</span>
                    <span className="text-gray-600">{c.status}</span>
                    <span className="text-gray-300">·</span>
                    <span className={c.source === 'google' ? 'font-medium text-indigo-600' : 'text-gray-500'}>
                      {c.source === 'google' ? 'Google Review' : 'QR Review'}
                    </span>
                    {c.author_name && (
                      <>
                        <span className="text-gray-300">·</span>
                        <span className="text-gray-600">{c.author_name}</span>
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {reviewUrl && (
                      <a
                        href={reviewUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-indigo-600 hover:underline"
                      >
                        Google Maps <ExternalLink size={11} />
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={assistLoadingId === c.id}
                      onClick={() => handleAiAssist(c.id)}
                      className="inline-flex items-center gap-1 text-indigo-700 font-medium hover:underline disabled:opacity-50"
                    >
                      <Sparkles size={12} />
                      {assistLoadingId === c.id ? 'Drafting...' : 'AI Reply & Plan'}
                    </button>
                    <span className="text-gray-400 tabular-nums">{new Date(c.created_at).toLocaleString()}</span>
                  </div>
                </div>

                <p className="text-sm text-gray-800">{c.description}</p>
                {c.severity_reason && <p className="text-xs text-gray-500">AI Reason: {c.severity_reason}</p>}

                {assist && (
                  <div className="bg-indigo-50/60 border border-indigo-200 rounded-lg p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-indigo-900">Gemini Drafted Customer Reply</span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => copyReply(c.id, assist.customer_reply)}
                          className="inline-flex items-center gap-1 text-indigo-700 font-medium hover:underline"
                        >
                          {copiedId === c.id ? <Check size={12} /> : <Copy size={12} />}
                          {copiedId === c.id ? 'Copied' : 'Copy Reply'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateField(c.id, {
                              status: STATUSES.includes(assist.recommended_status) ? assist.recommended_status : c.status,
                              resolution_notes: `${assist.root_cause} Action: ${assist.internal_action_steps.join('; ')}`,
                            })
                          }
                          className="text-indigo-700 font-medium hover:underline"
                        >
                          Apply to Resolution Notes
                        </button>
                      </div>
                    </div>
                    <p className="text-gray-800 bg-white border border-indigo-100 rounded p-2.5 leading-relaxed">
                      {assist.customer_reply}
                    </p>
                    <p className="text-gray-700">
                      <span className="font-semibold">Root Cause:</span> {assist.root_cause}
                    </p>
                    {assist.internal_action_steps?.length > 0 && (
                      <ul className="list-disc pl-5 text-gray-700 space-y-0.5">
                        {assist.internal_action_steps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-2 border-t border-gray-100">
                  <select
                    value={c.status}
                    onChange={(e) => updateField(c.id, { status: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  >
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>

                  <select
                    value={c.severity}
                    onChange={(e) => updateField(c.id, { severity: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  >
                    {SEVERITIES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>

                  <select
                    value={c.category_id}
                    onChange={(e) => updateField(c.id, { category_id: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </select>

                  <input
                    type="text"
                    defaultValue={c.assigned_to || ''}
                    placeholder="Assign to..."
                    onBlur={(e) => {
                      if (e.target.value !== (c.assigned_to || '')) {
                        updateField(c.id, { assigned_to: e.target.value });
                      }
                    }}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm"
                  />

                  <input
                    type="text"
                    key={`${c.id}-${c.resolution_notes || ''}`}
                    defaultValue={c.resolution_notes || ''}
                    placeholder="Resolution notes..."
                    onBlur={(e) => {
                      if (e.target.value !== (c.resolution_notes || '')) {
                        updateField(c.id, { resolution_notes: e.target.value });
                      }
                    }}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
