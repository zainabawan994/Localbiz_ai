import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Star, ArrowLeft, CheckCircle, MapPin } from 'lucide-react';
import api from '../api/client';

const FOCUS_AREAS = ['Overall', 'Product', 'Service', 'Staff', 'Delivery'];

export default function PublicReviewForm() {
  const { id } = useParams();
  const [rating, setRating] = useState(5);
  const [focusArea, setFocusArea] = useState('Overall');
  const [customerName, setCustomerName] = useState('');
  const [content, setContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  // Business shown at the top so the customer knows who they are reviewing.
  // 'loading' | 'ready' | 'missing'
  const [business, setBusiness] = useState(null);
  const [bizStatus, setBizStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    api
      .get(`/public/business/${id}`)
      .then((res) => {
        if (!active) return;
        setBusiness(res.data);
        setBizStatus('ready');
      })
      .catch(() => {
        if (active) setBizStatus('missing');
      });
    return () => {
      active = false;
    };
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/public/business/${id}/reviews`, {
        rating,
        focus_area: focusArea,
        content,
        customer_name: customerName || null,
      });
      setDone(true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border p-8 max-w-md w-full text-center">
          <CheckCircle size={48} className="text-green-500 mx-auto mb-4" />
          <h2 className="text-xl font-bold text-gray-800 mb-2">Thank you for your feedback!</h2>
          <p className="text-sm text-gray-500 mb-6">
            Your review{business?.name ? ` of ${business.name}` : ''} has been submitted.
          </p>
          <Link to={`/biz/${id}`} className="inline-block px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium">
            Back to Business Profile
          </Link>
        </div>
      </div>
    );
  }

  if (bizStatus === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6 text-sm text-gray-500">
        Loading…
      </div>
    );
  }

  if (bizStatus === 'missing') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm border p-8 max-w-md w-full text-center">
          <h2 className="text-xl font-bold text-gray-800 mb-2">Business not found</h2>
          <p className="text-sm text-gray-500 mb-6">This review link is not valid any more. Please check the QR code and try again.</p>
          <Link to="/discover" className="inline-block px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium">
            Browse businesses
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6 max-w-md w-full">
        <Link to={`/biz/${id}`} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-4">
          <ArrowLeft size={16} /> Back
        </Link>
        <div className="mb-5 flex items-center gap-3 border-b border-gray-200 pb-5">
          {business.logo_url ? (
            <img src={business.logo_url} alt="" className="h-12 w-12 shrink-0 rounded-lg border border-gray-200 object-cover" />
          ) : (
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-indigo-50 font-serif text-xl text-indigo-700">
              {business.name.charAt(0)}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-xs text-gray-500">You are reviewing</p>
            <h1 className="truncate font-serif text-2xl text-ink">{business.name}</h1>
            {(business.category?.name || business.address) && (
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-gray-500">
                {business.category?.name}
                {business.category?.name && business.address && <span aria-hidden="true">·</span>}
                {business.address && (
                  <>
                    <MapPin size={12} className="shrink-0" /> <span className="truncate">{business.address}</span>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Share your feedback</h2>

        {error && <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{error}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Rating</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-1"
                >
                  <Star
                    size={28}
                    className={n <= rating ? 'text-yellow-500 fill-yellow-500' : 'text-gray-300'}
                  />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">What is your feedback about?</label>
            <div className="flex flex-wrap gap-1.5">
              {FOCUS_AREAS.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => setFocusArea(area)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    focusArea === area
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {area}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Your Name (optional)</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Anonymous"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Review, Suggestion, or Complaint</label>
            <textarea
              required
              minLength={3}
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="Tell us about your experience..."
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Feedback'}
          </button>
        </form>
      </div>
    </div>
  );
}
