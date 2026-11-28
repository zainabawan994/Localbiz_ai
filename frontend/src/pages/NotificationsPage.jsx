import { useEffect, useState } from 'react';
import { Bell, Check } from 'lucide-react';
import api from '../api/client';

export default function NotificationsPage() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    api.get('/notifications').then((res) => setItems(res.data));
  }, []);

  const markRead = async (id) => {
    const { data } = await api.put(`/notifications/${id}/read`);
    setItems((prev) => prev.map((n) => (n.id === id ? data : n)));
  };

  const markAllRead = async () => {
    await api.put('/notifications/read-all');
    setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
  };

  const hasUnread = items.some((n) => !n.is_read);

  return (
    <div className="max-w-2xl space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">Notifications</h2>
        {hasUnread && (
          <button
            onClick={markAllRead}
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            Mark all as read
          </button>
        )}
      </div>
      <div className="bg-white rounded-xl border border-gray-200 divide-y">
        {items.length === 0 ? (
          <p className="p-6 text-sm text-gray-400">No notifications yet.</p>
        ) : (
          items.map((n) => (
            <div key={n.id} className={`p-4 flex items-start justify-between gap-4 ${n.is_read ? 'opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <Bell size={18} className="text-indigo-600 mt-0.5 shrink-0" />
                <div>
                  <p className="font-medium text-sm text-gray-800">{n.title}</p>
                  <p className="text-sm text-gray-600">{n.message}</p>
                  <p className="text-xs text-gray-400 mt-1 tabular-nums">{new Date(n.created_at).toLocaleString()}</p>
                </div>
              </div>
              {!n.is_read && (
                <button
                  onClick={() => markRead(n.id)}
                  className="flex items-center gap-1 text-xs text-indigo-600 hover:underline shrink-0"
                >
                  <Check size={14} /> Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
