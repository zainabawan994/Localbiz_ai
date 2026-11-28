import { useEffect, useState } from 'react';
import { Download, Printer, Copy, Check } from 'lucide-react';
import api from '../api/client';

export default function QRCodePage() {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api
      .get('/businesses/me/qr')
      .then((res) => setQr(res.data))
      .catch((err) => setError(err.response?.data?.detail || 'Create your business profile first.'));
  }, []);

  const handleCopy = () => {
    if (!qr?.qr_url) return;
    navigator.clipboard.writeText(qr.qr_url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    const res = await api.get('/businesses/me/qr/download', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'business-qr.png';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-800 p-4 rounded-xl max-w-md">
        {error}
      </div>
    );
  }

  if (!qr) return <p className="text-gray-500">Loading QR code...</p>;

  return (
    <div className="max-w-md">
      <h2 className="text-2xl font-bold text-gray-800 mb-6">My Business QR Code</h2>
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 flex flex-col items-center text-center">
        <img src={qr.qr_base64} alt="Business QR Code" className="w-60 h-60 border rounded-lg p-2 bg-white" />
        <p className="text-xs text-gray-500 mt-4 break-all">{qr.qr_url}</p>

        <div className="flex flex-wrap gap-3 mt-6 justify-center">
          <button
            onClick={handleDownload}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700"
          >
            <Download size={16} />
            Download PNG
          </button>
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            <Printer size={16} />
            Print
          </button>
          <button
            onClick={handleCopy}
            className="flex items-center gap-2 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            {copied ? <Check size={16} className="text-green-600" /> : <Copy size={16} />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>
      </div>
    </div>
  );
}
