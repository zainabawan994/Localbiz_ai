import { useEffect, useState } from 'react';
import { MapPin, Search, RefreshCw, ExternalLink, Star, Unlink } from 'lucide-react';
import api from '../api/client';

const EMPTY = {
  name: '',
  category_id: '',
  description: '',
  address: '',
  latitude: '',
  longitude: '',
  phone: '',
  opening_hours: '',
  products_services: '',
};

export default function BusinessProfile() {
  const [form, setForm] = useState(EMPTY);
  const [categories, setCategories] = useState([]);
  const [images, setImages] = useState([]);
  const [logoUrl, setLogoUrl] = useState('');
  const [exists, setExists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [googleInfo, setGoogleInfo] = useState(null);
  const [googleQuery, setGoogleQuery] = useState('');
  const [googleResults, setGoogleResults] = useState([]);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleMsg, setGoogleMsg] = useState({ type: '', text: '' });

  useEffect(() => {
    Promise.all([
      api.get('/businesses/categories'),
      api.get('/businesses/me').catch(() => null),
    ])
      .then(([catRes, bizRes]) => {
        setCategories(catRes.data);
        if (bizRes?.data) {
          const b = bizRes.data;
          setExists(true);
          setForm({
            name: b.name || '',
            category_id: b.category_id || '',
            description: b.description || '',
            address: b.address || '',
            latitude: b.latitude ?? '',
            longitude: b.longitude ?? '',
            phone: b.phone || '',
            opening_hours: b.opening_hours || '',
            products_services: (b.products_services || []).join(', '),
          });
          setImages(b.images || []);
          setLogoUrl(b.logo_url || '');
          setGoogleInfo({
            place_id: b.google_place_id,
            place_name: b.google_place_name,
            maps_uri: b.google_maps_uri,
            reviews_uri: b.google_reviews_uri,
            last_synced_at: b.google_last_synced_at,
          });
          setGoogleQuery([b.name, b.address].filter(Boolean).join(' '));
        } else if (catRes.data.length > 0) {
          setForm((f) => ({ ...f, category_id: catRes.data[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setMsg({ type: 'error', text: 'Geolocation is not supported by your browser.' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((f) => ({
          ...f,
          latitude: pos.coords.latitude.toFixed(6),
          longitude: pos.coords.longitude.toFixed(6),
        }));
      },
      () => setMsg({ type: 'error', text: 'Unable to retrieve your location.' }),
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg({ type: '', text: '' });
    try {
      const payload = {
        ...form,
        latitude: form.latitude !== '' ? parseFloat(form.latitude) : null,
        longitude: form.longitude !== '' ? parseFloat(form.longitude) : null,
        products_services: form.products_services,
      };
      const res = exists
        ? await api.put('/businesses/me', payload)
        : await api.post('/businesses', payload);
      setExists(true);
      setMsg({ type: 'success', text: exists ? 'Profile updated.' : 'Business created! QR code is ready.' });
      setImages(res.data.images || []);
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e, isLogo = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    setMsg({ type: '', text: '' });
    try {
      const { data } = await api.post(`/businesses/me/images?is_logo=${isLogo}`, fd);
      setImages((prev) => [...prev, data]);
      if (isLogo) setLogoUrl(data.image_url);
      setMsg({ type: 'success', text: isLogo ? 'Logo uploaded.' : 'Image uploaded.' });
    } catch (err) {
      setMsg({ type: 'error', text: err.response?.data?.detail || 'Upload failed' });
    }
  };

  const handleGoogleSearch = async (e) => {
    e.preventDefault();
    if (!googleQuery.trim()) return;
    setGoogleBusy(true);
    setGoogleMsg({ type: '', text: '' });
    try {
      const { data } = await api.get('/businesses/me/google-search', {
        params: { query: googleQuery.trim() },
      });
      setGoogleResults(data.places || []);
      if (!data.places?.length) {
        setGoogleMsg({ type: 'error', text: 'No matching Google Business profiles found. Try adding your city or street.' });
      }
    } catch (err) {
      setGoogleMsg({ type: 'error', text: err.response?.data?.detail || 'Google search failed' });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleLink = async (place) => {
    setGoogleBusy(true);
    setGoogleMsg({ type: '', text: '' });
    try {
      const { data } = await api.post('/businesses/me/google-link', {
        place_id: place.place_id,
        name: place.name,
        google_maps_uri: place.google_maps_uri,
        reviews_uri: place.reviews_uri,
        write_a_review_uri: place.write_a_review_uri,
      });
      setGoogleInfo({
        place_id: data.google_place_id,
        place_name: data.google_place_name,
        maps_uri: data.google_maps_uri,
        reviews_uri: data.google_reviews_uri,
        last_synced_at: data.google_last_synced_at,
      });
      setGoogleResults([]);
      setGoogleMsg({ type: 'success', text: `Linked to "${data.google_place_name}". Now click Sync Google Reviews to import complaints & reviews.` });
    } catch (err) {
      setGoogleMsg({ type: 'error', text: err.response?.data?.detail || 'Could not link Google Place' });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleUnlink = async () => {
    setGoogleBusy(true);
    setGoogleMsg({ type: '', text: '' });
    try {
      await api.post('/businesses/me/google-link', { place_id: null });
      setGoogleInfo({ place_id: null, place_name: null, maps_uri: null, reviews_uri: null, last_synced_at: null });
      setGoogleMsg({ type: 'success', text: 'Google Business listing unlinked.' });
    } catch (err) {
      setGoogleMsg({ type: 'error', text: err.response?.data?.detail || 'Could not unlink' });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleSync = async () => {
    setGoogleBusy(true);
    setGoogleMsg({ type: '', text: '' });
    try {
      const { data } = await api.post('/businesses/me/google-sync');
      setGoogleInfo((prev) => ({
        ...prev,
        place_id: data.place_id,
        place_name: data.place_name,
        reviews_uri: data.reviews_uri,
        last_synced_at: data.last_synced_at,
      }));
      setGoogleMsg({
        type: 'success',
        text: `Synced ${data.synced_reviews} Google review(s): ${data.new_reviews_imported} new imported, ${data.new_complaints_created} complaint(s) detected.`,
      });
    } catch (err) {
      setGoogleMsg({ type: 'error', text: err.response?.data?.detail || 'Google Reviews sync failed' });
    } finally {
      setGoogleBusy(false);
    }
  };

  if (loading) return <p className="text-gray-500">Loading...</p>;

  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">
        {exists ? 'My Business Profile' : 'Create Business Profile'}
      </h2>

      {msg.text && (
        <div
          className={`mb-4 p-3 rounded-lg text-sm ${
            msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Business Name</label>
          <input
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="e.g. Sunrise Coffee"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
          <select
            required
            value={form.category_id}
            onChange={(e) => setForm({ ...form, category_id: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Tell customers about your business..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Products & Services (comma-separated)
          </label>
          <input
            type="text"
            value={form.products_services}
            onChange={(e) => setForm({ ...form, products_services: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Espresso, Pastries, Catering, Wi-Fi"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="+1 555 234 5678"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Opening Hours</label>
            <input
              type="text"
              value={form.opening_hours}
              onChange={(e) => setForm({ ...form, opening_hours: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Mon-Sat 9am - 9pm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="Street, City"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-sm font-medium text-gray-700">Location Coordinates (for Nearby Discovery)</label>
            <button
              type="button"
              onClick={detectLocation}
              className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
            >
              <MapPin size={13} /> Use Current GPS
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="number"
              step="any"
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Latitude (e.g. 31.5204)"
            />
            <input
              type="number"
              step="any"
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Longitude (e.g. 74.3587)"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50"
        >
          {saving ? 'Saving...' : exists ? 'Update Profile' : 'Create Business'}
        </button>
      </form>

      {exists && (
        <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
          <h3 className="text-lg font-semibold text-gray-800">Images & Logo</h3>
          <div className="flex flex-wrap gap-4">
            <label className="cursor-pointer px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
              Upload Logo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e, true)} />
            </label>
            <label className="cursor-pointer px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
              Add Gallery Photo
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e, false)} />
            </label>
          </div>
          {logoUrl && (
            <div>
              <p className="text-xs text-gray-500 mb-1">Current Logo</p>
              <img src={logoUrl} alt="Logo" className="w-20 h-20 object-cover rounded-lg border" />
            </div>
          )}
          {images.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {images.map((img) => (
                <img key={img.id} src={img.image_url} alt="Business" className="w-full h-28 object-cover rounded-lg border" />
              ))}
            </div>
          )}
        </div>
      )}

      {exists && (
        <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-800">Google Reviews & Complaints Sync</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Connect your Google Business Profile to import public Google Maps reviews and automatically detect complaints.
            </p>
          </div>

          {googleMsg.text && (
            <div
              className={`p-3 rounded-lg text-sm ${
                googleMsg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'
              }`}
            >
              {googleMsg.text}
            </div>
          )}

          {googleInfo?.place_id ? (
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold text-gray-800">{googleInfo.place_name || form.name}</p>
                  <p className="text-xs text-gray-500 font-mono">Place ID: {googleInfo.place_id}</p>
                  {googleInfo.last_synced_at && (
                    <p className="text-xs text-gray-400 mt-1">
                      Last synced: {new Date(googleInfo.last_synced_at).toLocaleString()}
                    </p>
                  )}
                </div>
                {(googleInfo.reviews_uri || googleInfo.maps_uri) && (
                  <a
                    href={googleInfo.reviews_uri || googleInfo.maps_uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  >
                    View on Google Maps <ExternalLink size={12} />
                  </a>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={handleGoogleSync}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
                >
                  <RefreshCw size={15} className={googleBusy ? 'animate-spin' : ''} />
                  {googleBusy ? 'Syncing...' : 'Sync Google Reviews'}
                </button>
                <button
                  type="button"
                  disabled={googleBusy}
                  onClick={handleGoogleUnlink}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm hover:bg-white disabled:opacity-50"
                >
                  <Unlink size={14} /> Unlink
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleGoogleSearch} className="flex flex-wrap gap-2">
              <input
                type="text"
                value={googleQuery}
                onChange={(e) => setGoogleQuery(e.target.value)}
                placeholder="Search business name & city on Google Maps..."
                className="flex-1 min-w-[220px] border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                disabled={googleBusy}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 disabled:opacity-50"
              >
                <Search size={15} />
                {googleBusy ? 'Searching...' : 'Find on Google Maps'}
              </button>
            </form>
          )}

          {googleResults.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-xs font-medium text-gray-600">Select your Google Business listing:</p>
              {googleResults.map((p) => (
                <div key={p.place_id} className="flex flex-wrap items-center justify-between gap-3 p-3 border border-gray-200 rounded-lg">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{p.name}</p>
                    <p className="text-xs text-gray-500">{p.formatted_address}</p>
                    {p.rating !== null && (
                      <p className="text-xs text-gray-600 mt-0.5 flex items-center gap-1 tabular-nums">
                        <Star size={12} className="text-yellow-500 fill-yellow-500" />
                        {p.rating} ({p.user_rating_count ?? 0} Google reviews)
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={() => handleGoogleLink(p)}
                    className="px-3 py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Link Listing
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
