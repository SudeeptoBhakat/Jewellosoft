import axios from 'axios';
import { toast } from '../utils/toast';

const api = axios.create({
  baseURL: 'http://127.0.0.1:8000/api',
  headers: {
    'Content-Type': 'application/json'
  }
});

let _electronApiUrl = null;

api.interceptors.request.use(async config => {
  if (window.electronAPI) {
    if (!_electronApiUrl) {
      _electronApiUrl = await window.electronAPI.getApiUrl();
      api.defaults.baseURL = _electronApiUrl;
    }
    config.baseURL = _electronApiUrl;
  }

  try {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (err) {
    console.debug('[axios] Could not attach local token:', err?.message);
  }

  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

function clearLocalAuth() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('jewellosoft_shop_info');
  localStorage.removeItem('jewellosoft_hallmark_value');
  localStorage.removeItem('jewellosoft_product_suggestions');
}

api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const data = error.response?.data;

    // Determine if this is an authentication endpoint
    const url = originalRequest?.url || '';
    const isAuthEndpoint =
      url.includes('/accounts/auth/login/') ||
      url.includes('/accounts/auth/register/') ||
      url.includes('/accounts/auth/token/refresh/') ||
      url.includes('/auth/token/refresh/') ||
      url.includes('/accounts/auth/offline-login/');

    // Handle token rotation on 401 for protected endpoints
    if (status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      const refreshToken = localStorage.getItem('refresh_token');

      if (refreshToken) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then(token => {
              originalRequest.headers.Authorization = `Bearer ${token}`;
              return api(originalRequest);
            })
            .catch(err => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const baseUrl = api.defaults.baseURL || 'http://127.0.0.1:8000/api';
          // Use standalone axios to prevent recursive interceptor loop
          const refreshRes = await axios.post(`${baseUrl}/accounts/auth/token/refresh/`, {
            refresh: refreshToken,
          });

          const newAccess = refreshRes.data?.access_token || refreshRes.data?.access;
          const newRefresh = refreshRes.data?.refresh_token || refreshRes.data?.refresh;

          if (newAccess) {
            localStorage.setItem('access_token', newAccess);
            originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          }
          if (newRefresh) {
            localStorage.setItem('refresh_token', newRefresh);
          }

          processQueue(null, newAccess);
          return api(originalRequest);
        } catch (refreshErr) {
          processQueue(refreshErr, null);
          clearLocalAuth();
          return Promise.reject(refreshErr);
        } finally {
          isRefreshing = false;
        }
      } else {
        clearLocalAuth();
      }
    }

    const message = data?.message || data?.detail || error.message || 'Something went wrong';

    if (status === 401) {
      console.warn('[Auth] Session expired or unauthenticated.');
    } else if (status === 400) {
      console.warn('[Validation]', message, data?.errors || '');
      const details = data?.errors ? JSON.stringify(data.errors) : message;
      toast.warning(`Validation Error: ${details}`);
    } else if (status >= 500) {
      toast.error(`Server Error: ${message}`);
    }

    return Promise.reject(error);
  }
);

export function extractList(responseData) {
  if (!responseData) return [];
  if (Array.isArray(responseData)) return responseData;
  if (Array.isArray(responseData.data)) return responseData.data;
  if (Array.isArray(responseData.results)) return responseData.results;
  return [];
}

export default api;
