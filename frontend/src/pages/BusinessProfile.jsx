import { useEffect, useState } from 'react';
import api from '../api/client';

const EMPTY = {
  name: '',
  category_id: '',
  description: '',
  address: '',
  phone: '',
  opening_hours: '',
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
            phone: b.phone || '',
            opening_hours: b.opening_hours || '',
          });
          setImages(b.images || []);
          setLogoUrl(b.logo_url || '');
        } else if (catRes.data.length > 0) {
          setForm((f) => ({ ...f, category_id: catRes.data[0].id }));
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg({ type: '', text: '' });
    try {
      const res = exists
        ? await api.put('/businesses/me', form)
        : await api.post('/businesses', form);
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="+92 300 1234567"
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
            <div className="grid grid-cols-3 gap-3">
              {images.map((img) => (
                <img key={img.id} src={img.image_url} alt="Business" className="w-full h-28 object-cover rounded-lg border" />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
