import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Star, MapPin, Phone, Clock, MessageSquarePlus, Compass } from 'lucide-react';
import api from '../api/client';

export default function PublicBusiness() {
  const { id } = useParams();
  const [biz, setBiz] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/public/business/${id}`)
      .then((res) => setBiz(res.data))
      .catch(() => setError('Business not found.'));
  }, [id]);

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
              <span className="text-xs font-medium text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full">
                {biz.category?.name || 'Local Business'}
              </span>
              <h1 className="text-2xl font-bold text-gray-900 mt-1">{biz.name}</h1>
              <div className="flex items-center gap-1.5 text-sm text-gray-600 mt-1">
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
        </div>

        <div className="p-6 space-y-3 border-b border-gray-100 text-sm text-gray-600">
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
          <div className="p-6 border-b border-gray-100">
            <h2 className="text-sm font-semibold text-gray-800 mb-3">Recommended Partner Businesses</h2>
            <div className="space-y-2">
              {biz.recommended_partners.map((p) => (
                <Link
                  key={p.id}
                  to={`/biz/${p.id}`}
                  className="block p-3 bg-indigo-50/50 rounded-lg hover:bg-indigo-50 transition-colors"
                >
                  <p className="font-medium text-sm text-indigo-700">{p.name}</p>
                  <p className="text-xs text-gray-500">
                    {p.category_name || 'Partner'}{p.address ? ` • ${p.address}` : ''}
                  </p>
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="p-6">
          <h2 className="text-sm font-semibold text-gray-800 mb-3">Recent Reviews</h2>
          {biz.recent_reviews.length === 0 ? (
            <p className="text-sm text-gray-400">No reviews yet. Be the first to share your experience!</p>
          ) : (
            <div className="space-y-3">
              {biz.recent_reviews.map((r) => (
                <div key={r.id} className="p-3 bg-gray-50 rounded-lg">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span className="font-medium text-gray-700">{r.customer_name || 'Customer'}</span>
                    <span className="flex items-center gap-1">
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
      </div>
    </div>
  );
}
