export default function Landing() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-white flex flex-col items-center justify-center p-8">
      <h1 className="text-5xl font-bold text-indigo-600 mb-4">LocalBiz AI</h1>
      <p className="text-lg text-gray-600 mb-8 text-center max-w-xl">
        AI-powered business management, customer insights, and local business networking — all in one place.
      </p>
      <div className="flex gap-4">
        <a href="/login" className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors">
          Login
        </a>
        <a href="/register" className="px-6 py-3 border border-indigo-600 text-indigo-600 rounded-lg font-medium hover:bg-indigo-50 transition-colors">
          Register
        </a>
      </div>
    </div>
  );
}
