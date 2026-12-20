import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '/api';

export const TOKEN_KEY = 'fodder_sense_token';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/auth/login')) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== '/login' && window.location.pathname !== '/about') {
        window.dispatchEvent(new Event('fodder:unauthorized'));
      }
    }
    const message =
      error.response?.data?.message ||
      error.message ||
      'Unable to reach the server. Please try again.';
    error.friendlyMessage = message;
    return Promise.reject(error);
  }
);

export default api;
export { API_BASE };
