import { useEffect, useState } from 'react';
import api from '../api/client';

const SEVERITY_BADGE = {
  Low: 'bg-gray-100 text-gray-700',
  High: 'bg-orange-100 text-orange-800',
  Critical: 'bg-red-100 text-red-800',
};

const STATUSES = ['New', 'Under Review', 'In Progress', 'Resolved', 'Closed'];
const SEVERITIES = ['Low', 'High', 'Critical'];

export default function ComplaintsPage() {
  const [complaints, setComplaints] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/complaints', { params: statusFilter ? { status: statusFilter } : {} })
      .then((res) => setComplaints(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  };

  useEffect(load, [statusFilter]);

  const updateField = async (id, patch) => {
    const { data } = await api.put(`/complaints/${id}`, patch);
    setComplaints((prev) => prev.map((c) => (c.id === id ? data : c)));
  };

  if (error) {
    return <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Complaints Management</h2>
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
      </div>

      <div className="space-y-4">
        {complaints.length === 0 ? (
          <div className="bg-white rounded-xl border p-6 text-sm text-gray-400">No complaints found.</div>
        ) : (
          complaints.map((c) => (
            <div key={c.id} className="bg-white rounded-xl border border-gray-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
                    {c.category?.group_name}: {c.category?.name}
                  </span>
                  <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${SEVERITY_BADGE[c.severity]}`}>
                    {c.severity}
                  </span>
                </div>
                <span className="text-xs text-gray-400">{new Date(c.created_at).toLocaleString()}</span>
              </div>

              <p className="text-sm text-gray-800">{c.description}</p>
              {c.severity_reason && <p className="text-xs text-gray-500">AI Reason: {c.severity_reason}</p>}

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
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
          ))
        )}
      </div>
    </div>
  );
}
