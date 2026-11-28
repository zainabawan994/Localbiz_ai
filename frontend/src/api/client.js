import axios from 'axios';

let inMemoryToken = null;

// Fired when the server rejects the session, so the app can redirect to login.
export const AUTH_UNAUTHORIZED_EVENT = 'auth-unauthorized';

export function setAccessToken(token) {
  inMemoryToken = token || null;
}

export function getAccessToken() {
  return inMemoryToken;
}

export function clearAccessToken() {
  inMemoryToken = null;
}

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

api.interceptors.request.use((config) => {
  if (inMemoryToken) {
    if (typeof config.headers?.set === 'function') {
      config.headers.set('Authorization', `Bearer ${inMemoryToken}`);
    } else {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${inMemoryToken}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error?.response?.data?.quota_exceeded && error?.response?.data?.source === 'gmp') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    const url = error?.config?.url || '';
    const isLoginAttempt = /\/(auth|admin)\/(login|register|claim)$/.test(url);
    if (error?.response?.status === 401 && !isLoginAttempt) {
      inMemoryToken = null;
      window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT));
    }
    return Promise.reject(error);
  },
);

export default api;
