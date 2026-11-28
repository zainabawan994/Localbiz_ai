import { useEffect, useState, useCallback } from 'react';
import { Trash2, Download } from 'lucide-react';
import api from '../api/client';

function escapeCsvCell(val) {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function ExpensesPage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [form, setForm] = useState(() => ({
    amount: '',
    category_id: '',
    description: '',
    record_date: new Date().toISOString().slice(0, 10),
  }));
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/financials/expense-categories/mine')
      .then((catRes) => {
        setCategories(catRes.data);
        if (catRes.data.length > 0) {
          setForm((f) => ({ ...f, category_id: f.category_id || catRes.data[0].id }));
        }
      })
      .catch(() => {});
  }, []);

  const load = useCallback(() => {
    const params = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    if (categoryFilter) params.category_id = categoryFilter;
    api
      .get('/expenses', { params })
      .then((res) => setItems(res.data || []))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, [startDate, endDate, categoryFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const { data } = await api.post('/expenses', {
        ...form,
        amount: parseFloat(form.amount),
      });
      setItems((prev) => [data, ...prev]);
      setForm((f) => ({ ...f, amount: '', description: '' }));
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to add expense');
    }
  };

  const handleDelete = async (id) => {
    setError('');
    try {
      await api.delete(`/expenses/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not remove expense record');
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Date', 'Category', 'Description', 'Amount'],
      ...items.map((i) => [i.record_date, i.category?.name || 'Other', i.description || '', i.amount]),
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Expense Management</h2>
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
          <div className="text-sm font-semibold text-red-700 bg-red-50 px-4 py-2 rounded-lg tabular-nums">
            Total: {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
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
            required
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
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
            placeholder="Electricity bill..."
          />
        </div>
        <button type="submit" className="bg-indigo-600 text-white rounded-lg py-2 px-4 text-sm font-medium hover:bg-indigo-700">
          Add Expense
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-gray-500">Filter:</span>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-1.5 bg-white"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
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
              <tr><td colSpan={5} className="px-4 py-6 text-center text-gray-400">No expenses recorded yet.</td></tr>
            ) : (
              items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 text-gray-600 tabular-nums">{i.record_date}</td>
                  <td className="px-4 py-3 font-medium text-gray-800">{i.category?.name || 'Other'}</td>
                  <td className="px-4 py-3 text-gray-600">{i.description || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-red-600 tabular-nums">
                    -{i.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleDelete(i.id)}
                      className="text-gray-400 hover:text-red-600 p-1"
                      aria-label={`Delete expense ${i.description || i.category?.name || 'entry'}`}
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
