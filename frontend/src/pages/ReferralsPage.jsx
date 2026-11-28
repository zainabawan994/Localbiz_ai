import { useEffect, useState, useCallback } from 'react';
import api from '../api/client';

const REF_BADGE = {
  'Pending Business Confirmation': 'text-amber-700',
  'Customer Reported': 'text-blue-700',
  Confirmed: 'text-green-700',
  Disputed: 'text-red-700',
};

export default function ReferralsPage() {
  const [referrals, setReferrals] = useState([]);
  const [partnerships, setPartnerships] = useState([]);
  const [summary, setSummary] = useState(null);
  const [form, setForm] = useState({ partnership_id: '', customer_name: '', transaction_amount: '', notes: '' });
  const [verifyDrafts, setVerifyDrafts] = useState({});
  const [error, setError] = useState('');

  const load = useCallback(() => {
    Promise.all([api.get('/referrals'), api.get('/partnerships'), api.get('/referrals/summary')])
      .then(([refRes, partRes, sumRes]) => {
        setReferrals(refRes.data);
        const active = partRes.data.filter((p) => p.status === 'Active');
        setPartnerships(active);
        if (active.length > 0) {
          setForm((f) => (f.partnership_id ? f : { ...f, partnership_id: active[0].id }));
        }
        setSummary(sumRes.data);
      })
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/referrals', {
        partnership_id: form.partnership_id,
        customer_name: form.customer_name || null,
        notes: form.notes || null,
        transaction_amount: form.transaction_amount ? parseFloat(form.transaction_amount) : null,
      });
      setForm((f) => ({ ...f, customer_name: '', transaction_amount: '', notes: '' }));
      load();
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to record referral');
    }
  };

  const verify = async (id, confirm) => {
    const draft = verifyDrafts[id] || {};
    await api.put(`/referrals/${id}/verify`, {
      confirm,
      transaction_amount: draft.amount ? parseFloat(draft.amount) : null,
      confirmation_notes: draft.notes || null,
    });
    load();
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Referral Tracking & Statements</h2>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {[
            { label: 'Sent', value: summary.total_sent },
            { label: 'Received', value: summary.total_received },
            { label: 'Confirmed', value: summary.confirmed },
            { label: 'Pending', value: summary.pending },
            { label: 'Disputed', value: summary.disputed },
          ].map(({ label, value }) => (
            <div key={label} className="bg-white rounded-xl border border-gray-200 p-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="text-xl font-bold text-gray-800 mt-1 tabular-nums">{value}</p>
            </div>
          ))}
        </div>
      )}

      {partnerships.length > 0 && (
        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Active Partner</label>
            <select
              required
              value={form.partnership_id}
              onChange={(e) => setForm({ ...form, partnership_id: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {partnerships.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.is_incoming ? p.requester_name : p.recipient_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Customer Name</label>
            <input
              type="text"
              value={form.customer_name}
              onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Optional"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Amount (optional)</label>
            <input
              type="number"
              step="0.01"
              value={form.transaction_amount}
              onChange={(e) => setForm({ ...form, transaction_amount: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="0.00"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
              placeholder="Referred for pastry..."
            />
          </div>
          <button type="submit" className="bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium hover:bg-indigo-700">
            Refer Customer
          </button>
        </form>
      )}

      <div className="bg-white rounded-xl border border-gray-200 divide-y">
        {referrals.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No referrals recorded yet.</p>
        ) : (
          referrals.map((r) => (
            <div key={r.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium text-gray-800">
                      {r.referring_business_name} → {r.receiving_business_name}
                    </span>
                    <span className="text-gray-300">·</span>
                    <span className={`text-xs font-semibold ${REF_BADGE[r.status] || 'text-gray-600'}`}>
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-1 tabular-nums">
                    Customer: {r.customer_name || 'Guest'}
                    {r.transaction_amount ? ` · Amount: ${r.transaction_amount}` : ''}
                    {r.notes ? ` · ${r.notes}` : ''}
                    {r.confirmation_notes ? ` · Confirmation: ${r.confirmation_notes}` : ''}
                  </p>
                </div>
                {r.is_incoming && r.status !== 'Confirmed' && r.status !== 'Disputed' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      step="0.01"
                      placeholder={r.transaction_amount ? String(r.transaction_amount) : 'Amount'}
                      value={verifyDrafts[r.id]?.amount ?? ''}
                      onChange={(e) =>
                        setVerifyDrafts((prev) => ({
                          ...prev,
                          [r.id]: { ...prev[r.id], amount: e.target.value },
                        }))
                      }
                      className="w-24 border border-gray-300 rounded-lg px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Confirmation note"
                      value={verifyDrafts[r.id]?.notes ?? ''}
                      onChange={(e) =>
                        setVerifyDrafts((prev) => ({
                          ...prev,
                          [r.id]: { ...prev[r.id], notes: e.target.value },
                        }))
                      }
                      className="w-36 border border-gray-300 rounded-lg px-2 py-1 text-xs"
                    />
                    <button
                      onClick={() => verify(r.id, true)}
                      className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => verify(r.id, false)}
                      className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700"
                    >
                      Dispute
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {summary?.weekly_statements?.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
          <div className="px-5 py-3 border-b bg-gray-50 font-semibold text-sm text-gray-700">
            Weekly Referral Statements
          </div>
          <table className="w-full text-sm text-left">
            <thead className="text-gray-500 border-b">
              <tr>
                <th className="px-4 py-2">Week</th>
                <th className="px-4 py-2">Partner</th>
                <th className="px-4 py-2">Sent</th>
                <th className="px-4 py-2">Received</th>
                <th className="px-4 py-2">Confirmed</th>
                <th className="px-4 py-2 text-right">Confirmed Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {summary.weekly_statements.map((w, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-2 text-gray-700">{w.week}</td>
                  <td className="px-4 py-2 font-medium text-gray-800">{w.partner}</td>
                  <td className="px-4 py-2">{w.sent}</td>
                  <td className="px-4 py-2">{w.received}</td>
                  <td className="px-4 py-2">{w.confirmed}</td>
                  <td className="px-4 py-2 text-right">{w.total_amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
