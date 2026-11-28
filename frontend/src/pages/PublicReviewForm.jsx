import { useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Star, ArrowLeft, CheckCircle } from 'lucide-react';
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
          <p className="text-sm text-gray-500 mb-6">Your review has been submitted and analyzed.</p>
          <Link to={`/biz/${id}`} className="inline-block px-5 py-2.5 bg-indigo-600 text-white rounded-lg text-sm font-medium">
            Back to Business Profile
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
        <h2 className="text-xl font-bold text-gray-800 mb-4">Share Your Feedback</h2>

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
