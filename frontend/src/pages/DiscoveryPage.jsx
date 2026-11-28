import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Star, Search, Handshake } from 'lucide-react';
import api from '../api/client';

export default function DiscoveryPage({ ownerMode = false }) {
  const [businesses, setBusinesses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [coords, setCoords] = useState(null);
  const [msg, setMsg] = useState('');

  const load = (loc = coords) => {
    const params = {};
    if (q) params.q = q;
    if (categoryId) params.category_id = categoryId;
    if (loc) {
      params.lat = loc.lat;
      params.lng = loc.lng;
    }
    api.get('/public/discover', { params }).then((res) => setBusinesses(res.data));
  };

  useEffect(() => {
    api.get('/businesses/categories').then((res) => setCategories(res.data));
  }, []);

  useEffect(() => {
    load();
  }, [categoryId]);

  const useLocation = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      setCoords(loc);
      load(loc);
    });
  };

  const requestPartnership = async (recipientId) => {
    setMsg('');
    try {
      await api.post('/partnerships/request', { recipient_id: recipientId });
      setMsg('Partnership request sent!');
    } catch (err) {
      setMsg(err.response?.data?.detail || 'Could not send partnership request');
    }
  };

  return (
    <div className={ownerMode ? 'space-y-6' : 'min-h-screen bg-gray-50 p-6 max-w-5xl mx-auto space-y-6'}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-800">Discover Local Businesses</h2>
        <button
          onClick={useLocation}
          className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg text-sm text-gray-700 hover:bg-gray-50"
        >
          <MapPin size={16} className="text-indigo-600" />
          {coords ? 'Location Active' : 'Use My Location'}
        </button>
      </div>

      {msg && <div className="bg-indigo-50 text-indigo-800 p-3 rounded-lg text-sm">{msg}</div>}

      <div className="flex flex-wrap gap-3">
        <div className="flex-1 min-w-[200px] flex items-center bg-white border border-gray-300 rounded-lg px-3">
          <Search size={16} className="text-gray-400 mr-2" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search by name, service, or address..."
            className="w-full py-2 text-sm outline-none"
          />
        </div>
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <button
          onClick={() => load()}
          className="px-5 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
        >
          Search
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {businesses.length === 0 ? (
          <p className="text-sm text-gray-400">No businesses found.</p>
        ) : (
          businesses.map((b) => (
            <div key={b.id} className="bg-white rounded-xl border border-gray-200 p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-medium bg-indigo-50 text-indigo-700 px-2.5 py-0.5 rounded-full">
                    {b.category_name || 'Business'}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-gray-600">
                    <Star size={13} className="text-yellow-500 fill-yellow-500" />
                    {b.avg_rating || 'New'} ({b.review_count})
                  </span>
                </div>
                <h3 className="text-lg font-bold text-gray-800 mt-2">{b.name}</h3>
                {b.description && <p className="text-sm text-gray-600 mt-1 line-clamp-2">{b.description}</p>}
                {b.address && (
                  <p className="text-xs text-gray-400 mt-2 flex items-center gap-1">
                    <MapPin size={12} /> {b.address}
                    {b.distance_km !== null && ` (${b.distance_km} km)`}
                  </p>
                )}
              </div>

              <div className="flex gap-2 pt-2 border-t border-gray-100">
                <Link
                  to={`/biz/${b.id}`}
                  className="flex-1 text-center py-2 border border-gray-300 rounded-lg text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  View Profile
                </Link>
                {ownerMode && (
                  <button
                    onClick={() => requestPartnership(b.id)}
                    className="flex-1 flex items-center justify-center gap-1 py-2 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700"
                  >
                    <Handshake size={14} /> Partner
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
