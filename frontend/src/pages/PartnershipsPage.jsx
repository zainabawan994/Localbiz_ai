import { useEffect, useState } from 'react';
import api from '../api/client';

const STATUS_BADGE = {
  Pending: 'bg-amber-100 text-amber-800',
  Active: 'bg-green-100 text-green-800',
  Rejected: 'bg-red-100 text-red-800',
  Suspended: 'bg-gray-100 text-gray-700',
  Terminated: 'bg-red-50 text-red-600',
};

export default function PartnershipsPage() {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/partnerships')
      .then((res) => setItems(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  };

  useEffect(load, []);

  const respond = async (id, accept) => {
    await api.put(`/partnerships/${id}/respond`, { accept });
    load();
  };

  const updateStatus = async (id, status) => {
    await api.put(`/partnerships/${id}/status`, { status });
    load();
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">My Partnerships</h2>
      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="bg-white rounded-xl border p-6 text-sm text-gray-400">
            No partnerships yet. Visit Business Discovery to connect with nearby businesses.
          </div>
        ) : (
          items.map((p) => {
            const partnerName = p.is_incoming ? p.requester_name : p.recipient_name;
            return (
              <div key={p.id} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-gray-800">{partnerName}</h3>
                    <span className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${STATUS_BADGE[p.status] || 'bg-gray-100'}`}>
                      {p.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {p.is_incoming ? 'Incoming request' : 'Sent request'} • {new Date(p.created_at).toLocaleDateString()}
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
