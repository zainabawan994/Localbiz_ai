import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Star, MapPin, Phone, Clock, MessageSquarePlus, Compass, Handshake } from 'lucide-react';
import api from '../api/client';

export default function PublicBusiness() {
  const { id } = useParams();
  const [biz, setBiz] = useState(null);
  const [error, setError] = useState('');
  const [showRefForm, setShowRefForm] = useState(false);
  const [refForm, setRefForm] = useState({ partnership_id: '', customer_name: '', transaction_amount: '', notes: '' });
  const [refStatus, setRefStatus] = useState('');

  useEffect(() => {
    api
      .get(`/public/business/${id}`)
      .then((res) => {
        setBiz(res.data);
        if (res.data.recommended_partners?.length > 0) {
          setRefForm((f) => ({ ...f, partnership_id: res.data.recommended_partners[0].partnership_id }));
        }
      })
      .catch(() => setError('Business not found.'));
  }, [id]);

  const submitCustomerReferral = async (e) => {
    e.preventDefault();
    setRefStatus('');
    try {
      await api.post(`/public/business/${id}/referral-report`, {
        partnership_id: refForm.partnership_id,
        customer_name: refForm.customer_name || null,
        transaction_amount: refForm.transaction_amount ? parseFloat(refForm.transaction_amount) : null,
        notes: refForm.notes || null,
      });
      setRefStatus('Thank you! Your referral visit was reported for business confirmation.');
      setShowRefForm(false);
      setRefForm((f) => ({ ...f, customer_name: '', transaction_amount: '', notes: '' }));
    } catch (err) {
      setRefStatus(err.response?.data?.detail || 'Could not report referral.');
    }
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <p className="text-gray-600">{error}</p>
      </div>
    );
  }

  if (!biz) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <p className="text-gray-400">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <div className="max-w-lg mx-auto bg-white min-h-screen shadow-sm">
        <div className="p-6 border-b border-gray-100">
          <div className="flex items-center gap-4">
            {biz.logo_url && (
              <img src={biz.logo_url} alt={biz.name} className="w-16 h-16 rounded-xl object-cover border" />
            )}
            <div>
              <p className="text-xs font-medium text-indigo-600">
                {biz.category?.name || 'Local Business'}
              </p>
              <h1 className="text-2xl font-bold text-gray-900 mt-0.5">{biz.name}</h1>
              <div className="flex items-center gap-1.5 text-sm text-gray-600 mt-1 tabular-nums">
                <Star size={16} className="text-yellow-500 fill-yellow-500" />
                <span className="font-semibold">{biz.avg_rating || 'New'}</span>
                <span className="text-gray-400">({biz.review_count} reviews)</span>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <Link
              to={`/biz/${id}/review`}
              className="flex items-center justify-center gap-2 bg-indigo-600 text-white py-3 rounded-xl font-medium hover:bg-indigo-700 transition-colors text-sm"
            >
              <MessageSquarePlus size={18} />
              Give a Review
            </Link>
            <Link
              to="/discover"
              className="flex items-center justify-center gap-2 border border-indigo-600 text-indigo-600 py-3 rounded-xl font-medium hover:bg-indigo-50 transition-colors text-sm"
            >
              <Compass size={18} />
              Discover Nearby
            </Link>
          </div>
          {(biz.google_write_review_uri || biz.google_reviews_uri || biz.google_maps_uri) && (
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-indigo-600">
              {biz.google_reviews_uri && (
                <a href={biz.google_reviews_uri} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  Read Google Reviews →
                </a>
              )}
              {biz.google_write_review_uri && (
                <a href={biz.google_write_review_uri} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  Review on Google Maps →
                </a>
              )}
            </div>
          )}
        </div>

        <div className="p-6 space-y-3 border-b border-gray-100 text-sm text-gray-600">
          <h2 className="text-sm font-semibold text-gray-800">About This Business</h2>
          {biz.description && <p className="text-gray-700 leading-relaxed">{biz.description}</p>}
          {biz.address && (
            <div className="flex items-start gap-2">
              <MapPin size={16} className="text-gray-400 mt-0.5 shrink-0" />
              <span>{biz.address}</span>
            </div>
          )}
          {biz.phone && (
            <div className="flex items-center gap-2">
              <Phone size={16} className="text-gray-400 shrink-0" />
              <span>{biz.phone}</span>
            </div>
          )}
          {biz.opening_hours && (
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-gray-400 shrink-0" />
              <span>{biz.opening_hours}</span>
            </div>
          )}
          {biz.products_services?.length > 0 && (
            <div className="pt-2">
              <p className="text-xs font-semibold text-gray-700 mb-1">Products & Services</p>
              <p className="text-xs text-gray-600 leading-relaxed">
                {biz.products_services.join(' · ')}
              </p>
            </div>
          )}
        </div>

        {biz.images?.length > 0 && (
          <div className="p-6 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-800 mb-3">Photos</h2>
            <div className="grid grid-cols-2 gap-2">
              {biz.images.map((img) => (
                <img key={img.id} src={img.image_url} alt={biz.name} className="w-full h-28 object-cover rounded-lg" />
              ))}
            </div>
          </div>
        )}

        {biz.recommended_partners?.length > 0 && (
          <div className="p-6 border-b border-gray-100 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-gray-800">Recommended Partner Businesses</h2>
              <button
                type="button"
                onClick={() => setShowRefForm((v) => !v)}
                className="flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
              >
                <Handshake size={14} /> Referred by a partner?
              </button>
            </div>

            {refStatus && (
              <p className="text-xs bg-green-50 text-green-700 p-2.5 rounded-lg">{refStatus}</p>
            )}

            {showRefForm && (
              <form onSubmit={submitCustomerReferral} className="p-3 bg-gray-50 rounded-lg space-y-2.5 border border-gray-200">
                <select
                  value={refForm.partnership_id}
                  onChange={(e) => setRefForm({ ...refForm, partnership_id: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                >
                  {biz.recommended_partners.map((p) => (
                    <option key={p.partnership_id} value={p.partnership_id}>
                      Referred by {p.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Your name (optional)"
                    value={refForm.customer_name}
                    onChange={(e) => setRefForm({ ...refForm, customer_name: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Purchase amount"
                    value={refForm.transaction_amount}
                    onChange={(e) => setRefForm({ ...refForm, transaction_amount: e.target.value })}
                    className="border border-gray-300 rounded-lg px-2.5 py-1.5 text-xs bg-white"
                  />
                </div>
                <button type="submit" className="w-full py-1.5 bg-indigo-600 text-white rounded-lg text-xs font-medium hover:bg-indigo-700">
                  Report Referral Visit
                </button>
              </form>
            )}

            <div className="space-y-2">
              {biz.recommended_partners.map((p) => (
                <Link
                  key={p.id}
                  to={`/biz/${p.id}`}
                  className="block p-3 bg-indigo-50/50 rounded-lg hover:bg-indigo-50 transition-colors"
                >
                  <p className="font-medium text-sm text-indigo-700">{p.name}</p>
                  <p className="text-xs text-gray-500">
                    {p.category_name || 'Partner'}{p.address ? ` · ${p.address}` : ''}
                  </p>
                  {p.reward_terms && <p className="text-xs text-indigo-600 mt-0.5">{p.reward_terms}</p>}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="p-6 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">Recent Reviews</h2>
          {biz.recent_reviews.length === 0 ? (
            <p className="text-sm text-gray-400">No reviews yet. Be the first to share your experience!</p>
          ) : (
            <div className="space-y-3">
              {biz.recent_reviews.map((r) => (
                <div key={r.id} className="p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span className="font-medium text-gray-700">{r.customer_name || 'Customer'}</span>
                    <span className="flex items-center gap-1 tabular-nums">
                      <Star size={12} className="text-yellow-500 fill-yellow-500" />
                      {r.rating}/5
                    </span>
                  </div>
                  <p className="text-sm text-gray-700">{r.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {biz.similar_businesses?.length > 0 && (
          <div className="p-6">
            <h2 className="text-sm font-semibold text-gray-800 mb-3">Explore Other Local Businesses</h2>
            <div className="space-y-2">
              {biz.similar_businesses.map((sb) => (
                <Link
                  key={sb.id}
                  to={`/biz/${sb.id}`}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  <div>
                    <p className="text-sm font-medium text-gray-800">{sb.name}</p>
                    <p className="text-xs text-gray-500">{sb.category_name || 'Business'}</p>
                  </div>
                  <span className="text-xs text-gray-600 tabular-nums">
                    ★ {sb.avg_rating || 'New'}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
