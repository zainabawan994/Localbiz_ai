import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/AuthLayout';
import FormField, { FormAlert, SubmitButton } from '../components/FormField';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate({ email, password }) {
  const errors = {};
  if (!email.trim()) errors.email = 'Enter your email address.';
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Enter your password.';
  return errors;
}

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { signIn } = useAuth();
  // Send the user back to the protected page they originally tried to open.
  const redirectTo = location.state?.from?.pathname
    ? `${location.state.from.pathname}${location.state.from.search || ''}`
    : '/dashboard';

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const update = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const submit = async (values) => {
    const found = validate(values);
    setErrors(found);
    setServerError('');
    if (Object.keys(found).length) return;

    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', {
        email: values.email.trim().toLowerCase(),
        password: values.password,
      });
      if (!data?.access_token) {
        setServerError('Could not start your session. Please try again.');
        return;
      }
      signIn(data.access_token, data.user);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const status = err.response?.status;
      if (status === 401) setServerError('The email or password is incorrect.');
      else setServerError(err.response?.data?.detail || 'Could not log in. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submit(form);
  };

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back. Enter your details to open your dashboard."
      footer={
        <p>
          New to LocalBiz?{' '}
          <Link to="/register" className="font-medium text-forest hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <FormAlert>{serverError}</FormAlert>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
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
          autoFocus
        />
        <FormField
          label="Password"
          type="password"
          name="password"
          autoComplete="current-password"
          value={form.password}
          onChange={update('password')}
          error={errors.password}
          disabled={loading}
        />
        <SubmitButton loading={loading} loadingText="Logging in…">
          Log in
        </SubmitButton>
      </form>
    </AuthLayout>
  );
}
