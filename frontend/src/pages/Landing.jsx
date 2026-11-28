import { Link } from 'react-router-dom';

export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-white flex flex-col items-center justify-center px-4 py-8 sm:p-8">
      <h1 className="text-3xl sm:text-5xl font-bold text-indigo-600 mb-3 sm:mb-4 text-center">
        LocalBiz AI
      </h1>
      <p className="text-base sm:text-lg text-gray-600 mb-6 sm:mb-8 text-center max-w-xl">
        AI-powered business management, customer insights, and local business networking — all in one place.
      </p>
      <div className="flex flex-col sm:flex-row flex-wrap justify-center gap-3 sm:gap-4 w-full max-w-md sm:max-w-none">
        <Link
          to="/login"
          className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors text-center"
        >
          Login
        </Link>
        <Link
          to="/register"
          className="px-6 py-3 border border-indigo-600 text-indigo-600 rounded-lg font-medium hover:bg-indigo-50 transition-colors text-center"
        >
          Register
        </Link>
        <Link
          to="/discover"
          className="px-6 py-3 border border-gray-300 bg-white text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors text-center"
        >
          Discover Businesses
        </Link>
      </div>
      <div className="mt-8">
        <Link
          to="/admin"
          className="text-xs font-medium text-gray-500 hover:text-indigo-600 transition-colors"
        >
          Platform Admin Console →
        </Link>
      </div>
    </div>
  );
}
