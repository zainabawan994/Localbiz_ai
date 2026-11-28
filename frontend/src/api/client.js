import axios from 'axios';

let inMemoryToken = null;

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
    return Promise.reject(error);
  },
);

export default api;
