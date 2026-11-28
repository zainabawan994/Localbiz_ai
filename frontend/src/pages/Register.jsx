import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/AuthLayout';
import FormField, { FormAlert, SubmitButton } from '../components/FormField';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Kept in sync with the server rules in server/auth.ts.
const PASSWORD_RULES = [
  { test: (p) => p.length >= 8, label: 'At least 8 characters' },
  { test: (p) => /[A-Za-z]/.test(p) && /\d/.test(p), label: 'Contains a letter and a number' },
];

function validate({ fullName, email, password, confirm }) {
  const errors = {};
  const name = fullName.trim();
  if (!name) errors.fullName = 'Enter your full name.';
  else if (name.length < 2) errors.fullName = 'Name is too short.';
  else if (name.length > 100) errors.fullName = 'Name must be 100 characters or fewer.';

  if (!email.trim()) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address.';

  if (!password) errors.password = 'Create a password.';
  else if (!PASSWORD_RULES.every((r) => r.test(password))) errors.password = 'Password does not meet the requirements below.';
  else if (password.length > 128) errors.password = 'Password must be 128 characters or fewer.';

  if (!confirm) errors.confirm = 'Re-enter your password.';
  else if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}

export default function Register() {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [form, setForm] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      const { data } = await api.post('/auth/register', {
        full_name: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      if (data?.access_token) {
        signIn(data.access_token, data.user);
        navigate('/dashboard', { replace: true });
      } else {
        navigate('/login', { replace: true });
      }
    } catch (err) {
      const detail = err.response?.data?.detail || '';
      if (/already registered/i.test(detail)) {
        setErrors({ email: 'An account with this email already exists.' });
      } else {
        setServerError(detail || 'Could not create your account. Check your connection and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Set up your owner account. It takes less than a minute."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-forest hover:underline">
            Log in
          </Link>
        </p>
      }
    >
      <FormAlert>{serverError}</FormAlert>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <FormField
          label="Full name"
          name="name"
          autoComplete="name"
          placeholder="Amina Tariq"
          value={form.fullName}
          onChange={update('fullName')}
          error={errors.fullName}
          disabled={loading}
          maxLength={100}
          autoFocus
        />
        <FormField
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          placeholder="you@business.com"
          value={form.email}
          onChange={update('email')}
          error={errors.email}
          disabled={loading}
        />
        <div>
          <FormField
            label="Password"
            type="password"
            name="new-password"
            autoComplete="new-password"
            value={form.password}
            onChange={update('password')}
            error={errors.password}
            disabled={loading}
            maxLength={128}
          />
          <ul className="mt-2 space-y-1 text-sm" aria-label="Password requirements">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(form.password);
              return (
                <li key={rule.label} className={`flex items-center gap-2 ${met ? 'text-green-700' : 'text-muted'}`}>
                  <Check size={14} className={met ? 'opacity-100' : 'opacity-30'} aria-hidden="true" />
                  {rule.label}
                  <span className="sr-only">{met ? '(met)' : '(not met)'}</span>
                </li>
              );
            })}
          </ul>
        </div>
        <FormField
          label="Confirm password"
          type="password"
          name="confirm-password"
          autoComplete="new-password"
          value={form.confirm}
          onChange={update('confirm')}
          error={errors.confirm}
          disabled={loading}
          maxLength={128}
        />
        <SubmitButton loading={loading} loadingText="Creating account…">
          Create account
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
