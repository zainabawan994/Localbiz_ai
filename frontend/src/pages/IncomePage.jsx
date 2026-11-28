import { useEffect, useState, useCallback } from 'react';
import { Trash2, Download } from 'lucide-react';
import api from '../api/client';

const INCOME_CATS = ['Sales', 'Services', 'Online Orders', 'Other'];

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function escapeCsvCell(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function IncomePage() {
  const [items, setItems] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [form, setForm] = useState(() => ({
    amount: '',
    category: 'Sales',
    description: '',
    record_date: todayIso(),
  }));
  const [error, setError] = useState('');

  const load = useCallback(() => {
    const params = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    if (categoryFilter) params.category = categoryFilter;
    api
      .get('/income', { params })
      .then((res) => setItems(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, [startDate, endDate, categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/income', {
        ...form,
        amount: parseFloat(form.amount),
      });
      setItems((prev) => [data, ...prev]);
      setForm((f) => ({ ...f, amount: '', description: '' }));
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to add income');
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await api.delete(`/income/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not remove income record');
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Date', 'Category', 'Description', 'Amount'],
      ...items.map((i) => [i.record_date, i.category, i.description || '', i.amount]),
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `income-${todayIso()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const [dateBounds] = useState(() => ({
    todayStr: todayIso(),
    weekAgo: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
  }));
  const { todayStr, weekAgo } = dateBounds;
  const monthPrefix = todayStr.slice(0, 7);

  const dailyTotal = items.filter((i) => i.record_date === todayStr).reduce((s, i) => s + i.amount, 0);
  const weeklyTotal = items.filter((i) => i.record_date >= weekAgo).reduce((s, i) => s + i.amount, 0);
  const monthlyTotal = items.filter((i) => i.record_date.startsWith(monthPrefix)).reduce((s, i) => s + i.amount, 0);
  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Income Management</h2>
        <div className="flex items-center gap-3">
          {items.length > 0 && (
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm text-gray-700 hover:bg-gray-50"
            >
              <Download size={14} /> Export CSV
            </button>
          )}
          <div className="text-sm font-semibold text-green-700 bg-green-50 px-4 py-2 rounded-lg tabular-nums">
            Filtered Total: {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">Today</p>
          <p className="text-xl font-bold text-green-600 mt-1 tabular-nums">
            {dailyTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">Last 7 Days</p>
          <p className="text-xl font-bold text-green-600 mt-1 tabular-nums">
            {weeklyTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500">This Month</p>
          <p className="text-xl font-bold text-green-600 mt-1 tabular-nums">
            {monthlyTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      {error && <div className="bg-amber-50 border border-amber-200 text-amber-800 p-3 rounded-lg text-sm">{error}</div>}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-5 grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Amount</label>
          <input
            type="number"
            step="0.01"
            min="0.01"
            required
            value={form.amount}
            onChange={(e) => setForm({ ...form, amount: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            placeholder="0.00"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Category</label>
          <select
            value={form.category}
            onChange={(e) => setForm({ ...form, category: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            {INCOME_CATS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Date</label>
          <input
            type="date"
            required
            value={form.record_date}
            onChange={(e) => setForm({ ...form, record_date: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
          <input
            type="text"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            placeholder="Daily sales..."
          />
        </div>
        <button type="submit" className="bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium hover:bg-indigo-700">
          Add Income
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-gray-500">Filter history:</span>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 bg-white"
        >
          <option value="">All Categories</option>
          {INCOME_CATS.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <input
          type="date"
          value={startDate}
          onChange={(e) => setStartDate(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 bg-white"
        />
        <span className="text-gray-400">to</span>
        <input
          type="date"
          value={endDate}
          onChange={(e) => setEndDate(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 bg-white"
        />
        {(startDate || endDate || categoryFilter) && (
          <button
            type="button"
            onClick={() => {
              setStartDate('');
              setEndDate('');
              setCategoryFilter('');
            }}
            className="text-xs text-indigo-600 hover:underline"
          >
            Clear
          </button>
        )}
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 text-gray-600 border-b">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-right">Amount</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No income records yet.</td></tr>
            ) : (
              items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 text-gray-600 tabular-nums">{i.record_date}</td>
                  <td className="px-4 py-3 font-medium text-gray-800">{i.category}</td>
                  <td className="px-4 py-3 text-gray-600">{i.description || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-green-600 tabular-nums">
                    +{i.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(i.id)}
                      className="text-gray-400 hover:text-red-600 p-1"
                      aria-label={`Delete income ${i.description || i.category}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
