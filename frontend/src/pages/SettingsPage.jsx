import { useEffect, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import api from '../api/client';

const GROUPS = ['Business', 'Logistics', 'Behavior'];

export default function SettingsPage() {
  const [user, setUser] = useState({ full_name: '', email: '' });
  const [threshold, setThreshold] = useState(80);
  const [hasBusiness, setHasBusiness] = useState(false);

  const [complaintCats, setComplaintCats] = useState([]);
  const [newCompGroup, setNewCompGroup] = useState('Business');
  const [newCompName, setNewCompName] = useState('');

  const [expenseCats, setExpenseCats] = useState([]);
  const [newExpName, setNewExpName] = useState('');

  const [msg, setMsg] = useState({ type: '', text: '' });

  const load = () => {
    Promise.all([
      api.get('/auth/me'),
      api.get('/businesses/me').catch(() => null),
      api.get('/complaints/categories/mine'),
      api.get('/financials/expense-categories/mine'),
    ]).then(([uRes, bRes, ccRes, ecRes]) => {
      setUser({ full_name: uRes.data.full_name, email: uRes.data.email });
      if (bRes?.data) {
        setHasBusiness(true);
        setThreshold(bRes.data.budget_alert_threshold ?? 80);
      }
      setComplaintCats(ccRes.data || []);
      setExpenseCats(ecRes.data || []);
    });
  };

  useEffect(load, []);

  const saveAccount = async (e) => {
    e.preventDefault();
    setMsg({ type: '', text: '' });
    try {
      await api.put('/auth/me', { full_name: user.full_name });
      if (hasBusiness) {
        await api.put('/businesses/me', { budget_alert_threshold: Number(threshold) });
      }
      setMsg({ type: 'success', text: 'Settings saved.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Could not save settings.' });
    }
  };

  const addComplaintCategory = async (e) => {
    e.preventDefault();
    if (!newCompName.trim()) return;
    setMsg({ type: '', text: '' });
    try {
      await api.post('/complaints/categories', { group_name: newCompGroup, name: newCompName.trim() });
      setNewCompName('');
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Could not add category.' });
    }
  };

  const deleteComplaintCategory = async (id) => {
    await api.delete(`/complaints/categories/${id}`);
    load();
  };

  const addExpenseCategory = async (e) => {
    e.preventDefault();
    if (!newExpName.trim()) return;
    setMsg({ type: '', text: '' });
    try {
      await api.post('/financials/expense-categories', { name: newExpName.trim() });
      setNewExpName('');
      load();
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Could not add expense category.' });
    }
  };

  const deleteExpenseCategory = async (id) => {
    await api.delete(`/financials/expense-categories/${id}`);
    load();
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-2xl font-bold text-gray-800">Settings</h2>

      {msg.text && (
        <div
          className={`p-3 rounded-lg text-sm ${
            msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={saveAccount} className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <h3 className="font-semibold text-gray-800">Account & Alert Preferences</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Owner Name</label>
            <input
              type="text"
              required
              value={user.full_name}
              onChange={(e) => setUser({ ...user, full_name: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input
              type="email"
              disabled
              value={user.email}
              className="w-full border border-gray-200 bg-gray-50 text-gray-500 rounded-lg px-3 py-2 text-sm"
            />
          </div>
        </div>

        {hasBusiness && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Budget Warning Alert Threshold ({threshold}%)
            </label>
            <input
              type="range"
              min={50}
              max={95}
              step={5}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              className="w-full max-w-sm"
            />
            <p className="text-xs text-gray-500 mt-1">
              Receive a notification when monthly spending reaches {threshold}% of your budget.
            </p>
          </div>
        )}

        <button
          type="submit"
          className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
        >
          Save Settings
        </button>
      </form>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-800">Configurable Complaint Categories</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Add custom complaint categories tailored to your business operations.
          </p>
        </div>

        {hasBusiness && (
          <form onSubmit={addComplaintCategory} className="flex flex-wrap gap-2">
            <select
              value={newCompGroup}
              onChange={(e) => setNewCompGroup(e.target.value)}
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
            >
              {GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
            <input
              type="text"
              value={newCompName}
              onChange={(e) => setNewCompName(e.target.value)}
              placeholder="e.g. Hygiene or Wi-Fi speed"
              className="flex-1 min-w-[200px] border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              <Plus size={16} /> Add Category
            </button>
          </form>
        )}

        <div className="divide-y divide-gray-100 text-sm max-h-64 overflow-y-auto">
          {complaintCats.map((c) => (
            <div key={c.id} className="py-2 flex items-center justify-between">
              <span className="text-gray-800">
                <span className="text-gray-400 mr-2">{c.group_name} /</span>
                {c.name}
              </span>
              {c.business_id ? (
                <button
                  onClick={() => deleteComplaintCategory(c.id)}
                  className="text-red-600 hover:text-red-700 p-1"
                  aria-label={`Remove ${c.name}`}
                >
                  <Trash2 size={15} />
                </button>
              ) : (
                <span className="text-xs text-gray-400">Default</span>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
        <div>
          <h3 className="font-semibold text-gray-800">Configurable Expense Categories</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Add custom operational cost categories for expense tracking and category budgets.
          </p>
        </div>

        {hasBusiness && (
          <form onSubmit={addExpenseCategory} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newExpName}
              onChange={(e) => setNewExpName(e.target.value)}
              placeholder="e.g. Packaging Supplies"
              className="flex-1 min-w-[200px] border border-gray-300 rounded-lg px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
            >
              <Plus size={16} /> Add Category
            </button>
          </form>
        )}

        <div className="divide-y divide-gray-100 text-sm">
          {expenseCats.map((c) => (
            <div key={c.id} className="py-2 flex items-center justify-between">
              <span className="text-gray-800">{c.name}</span>
              {c.business_id ? (
                <button
                  onClick={() => deleteExpenseCategory(c.id)}
                  className="text-red-600 hover:text-red-700 p-1"
                  aria-label={`Remove ${c.name}`}
                >
                  <Trash2 size={15} />
                </button>
              ) : (
                <span className="text-xs text-gray-400">Default</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
