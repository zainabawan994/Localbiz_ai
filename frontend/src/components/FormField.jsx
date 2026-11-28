import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const inputBase =
  'w-full rounded-md border bg-white px-3.5 py-2.5 text-ink placeholder:text-gray-400 outline-none transition-colors focus:border-forest focus:ring-2 focus:ring-forest/15 disabled:opacity-60';

/**
 * Labelled input with an inline error message and optional hint.
 * Pass type="password" to get a show / hide toggle.
 */
export default function FormField({ label, error, hint, type = 'text', className = '', ...inputProps }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={`${inputBase} ${isPassword ? 'pr-11' : ''} ${error ? 'border-red-500' : 'border-gray-300'}`}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-gray-500 hover:text-ink"
            aria-label={visible ? 'Hide password' : 'Show password'}
          >
            {visible ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
      </div>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-sm text-red-600">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function FormAlert({ children, tone = 'error' }) {
  if (!children) return null;
  const styles = tone === 'error' ? 'border-red-200 bg-red-50 text-red-700' : 'border-green-200 bg-green-50 text-green-700';
  return (
    <div role="alert" className={`mb-6 rounded-md border px-4 py-3 text-sm ${styles}`}>
      {children}
    </div>
  );
}

export function SubmitButton({ loading, children, loadingText }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="w-full rounded-md bg-forest px-4 py-3 font-medium text-white transition-colors hover:bg-forest-dark disabled:opacity-60"
    >
      {loading ? loadingText : children}
    </button>
  );
}
