import { useEffect, useState, useCallback } from 'react';
import { Sparkles, Handshake } from 'lucide-react';
import api from '../api/client';

const STATUS_STYLE = {
  Pending: 'text-amber-700',
  Active: 'text-green-700',
  Rejected: 'text-red-700',
  Suspended: 'text-gray-600',
  Terminated: 'text-red-600',
};

export default function PartnershipsPage() {
  const [items, setItems] = useState([]);
  const [aiMatches, setAiMatches] = useState(null);
  const [matchLoading, setMatchLoading] = useState(false);
  const [matchNotice, setMatchNotice] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api
      .get('/partnerships')
      .then((res) => setItems(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const respond = async (id, accept) => {
    await api.put(`/partnerships/${id}/respond`, { accept });
    load();
  };

  const updateStatus = async (id, status) => {
    await api.put(`/partnerships/${id}/status`, { status });
    load();
  };

  const findAiMatches = async () => {
    setMatchLoading(true);
    setMatchNotice('');
    try {
      const { data } = await api.post('/partnerships/ai-matches');
      setAiMatches(data.matches || []);
      if (!data.matches?.length) {
        setMatchNotice('All registered local businesses are already active or pending partners.');
      }
    } catch (err) {
      setMatchNotice(err.response?.data?.detail || 'Could not load AI partnership matches.');
    } finally {
      setMatchLoading(false);
    }
  };

  const sendMatchRequest = async (match) => {
    setMatchNotice('');
    try {
      await api.post('/partnerships/request', {
        recipient_id: match.business_id,
        reward_terms: match.suggested_reward_terms,
      });
      setAiMatches((prev) => (prev || []).filter((m) => m.business_id !== match.business_id));
      setMatchNotice(`Partnership request sent to ${match.business?.name || 'partner'}!`);
      load();
    } catch (err) {
      setMatchNotice(err.response?.data?.detail || 'Could not send partnership request.');
    }
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">My Partnerships</h2>
        <button
          type="button"
          disabled={matchLoading}
          onClick={findAiMatches}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
        >
          <Sparkles size={14} />
          {matchLoading ? 'Finding Matches...' : 'Find AI Partner Matches'}
        </button>
      </div>

      {matchNotice && (
        <div className="bg-indigo-50 border border-indigo-200 text-indigo-800 px-4 py-3 rounded-xl text-sm">
          {matchNotice}
        </div>
      )}

      {aiMatches && aiMatches.length > 0 && (
        <div className="bg-white rounded-xl border border-indigo-200 p-5 space-y-4">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2 text-sm">
            <Sparkles size={15} className="text-indigo-600" />
            Gemini Recommended Local Partners
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {aiMatches.map((m) => (
              <div key={m.business_id} className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">{m.business?.name}</p>
                    <p className="text-xs text-indigo-600">{m.business?.category_name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => sendMatchRequest(m)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700"
                  >
                    <Handshake size={13} /> Send Request
                  </button>
                </div>
                <p className="text-xs text-gray-700">{m.match_reason}</p>
                <p className="text-xs text-gray-600">
                  <span className="font-semibold">Suggested Terms:</span> {m.suggested_reward_terms}
                </p>
                <p className="text-xs text-gray-500">
                  <span className="font-semibold">Cross-Promo:</span> {m.cross_promo_idea}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="bg-white rounded-xl border p-6 text-sm text-gray-400">
            No partnerships yet. Visit Business Discovery or use AI Partner Matches to connect with nearby businesses.
          </div>
        ) : (
          items.map((p) => {
            const partnerName = p.is_incoming ? p.requester_name : p.recipient_name;
            return (
              <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-gray-800">{partnerName}</h3>
                    <span className="text-gray-300">·</span>
                    <span className={`text-xs font-semibold ${STATUS_STYLE[p.status] || 'text-gray-600'}`}>
                      {p.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1 tabular-nums">
                    {p.is_incoming ? 'Incoming request' : 'Sent request'} · {new Date(p.created_at).toLocaleDateString()}
                  </p>
                  {p.reward_terms && <p className="text-xs text-gray-600 mt-1">Terms: {p.reward_terms}</p>}
                </div>

                <div className="flex gap-2">
                  {p.status === 'Pending' && p.is_incoming && (
                    <>
                      <button
                        onClick={() => respond(p.id, true)}
                        className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700"
                      >
                        Accept
                      </button>
                      <button
                        onClick={() => respond(p.id, false)}
                        className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {p.status === 'Active' && (
                    <>
                      <button
                        onClick={() => updateStatus(p.id, 'Suspended')}
                        className="px-3 py-1.5 border border-gray-300 text-gray-700 rounded-lg text-xs hover:bg-gray-50"
                      >
                        Suspend
                      </button>
                      <button
                        onClick={() => updateStatus(p.id, 'Terminated')}
                        className="px-3 py-1.5 border border-red-300 text-red-600 rounded-lg text-xs hover:bg-red-50"
                      >
                        Terminate
                      </button>
                    </>
                  )}
                  {p.status === 'Suspended' && (
                    <button
                      onClick={() => updateStatus(p.id, 'Active')}
                      className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs hover:bg-indigo-700"
                    >
                      Reactivate
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
