import { useEffect, useState } from 'react';
import api from '../api/client';

export default function ExpensesPage() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState({
    amount: '',
    category_id: '',
    description: '',
    record_date: new Date().toISOString().slice(0, 10),
  });
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/financials/expense-categories'),
      api.get('/expenses').catch((err) => {
        setError(err.response?.data?.detail || 'Create your business profile first.');
        return { data: [] };
      }),
    ]).then(([catRes, expRes]) => {
      setCategories(catRes.data);
      if (catRes.data.length > 0) {
        setForm((f) => ({ ...f, category_id: catRes.data[0].id }));
      }
      setItems(expRes.data || []);
    });
  }, []);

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

  const total = items.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">Expense Management</h2>
        <div className="text-sm font-semibold text-red-700 bg-red-50 px-4 py-2 rounded-lg">
          Total: {total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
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

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 text-gray-600 border-b">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3">Description</th>
              <th className="px-4 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {items.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-6 text-center text-gray-400">No expenses recorded yet.</td></tr>
            ) : (
              items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3 text-gray-600">{i.record_date}</td>
                  <td className="px-4 py-3 font-medium text-gray-800">{i.category?.name || 'Other'}</td>
                  <td className="px-4 py-3 text-gray-600">{i.description || '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-red-600">
                    -{i.amount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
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
