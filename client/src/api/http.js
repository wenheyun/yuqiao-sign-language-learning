import axios from 'axios';

// 默认同域部署；Qoder Sites 等静态托管场景可通过 VITE_API_BASE 指向 Railway 后端。
const API_BASE = import.meta.env.VITE_API_BASE || '/api';
const ASSET_BASE = (import.meta.env.VITE_ASSET_BASE || '').replace(/\/$/, '');

export const http = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
});

// 后端返回的 /uploads/... 是相对路径，跨域托管时需要补全为后端域名。
function withAssetBase(value) {
  if (!ASSET_BASE || typeof value !== 'string') return value;
  if (value.startsWith('/uploads/')) return `${ASSET_BASE}${value}`;
  return value;
}

function mapAssetUrls(value) {
  if (typeof value === 'string') return withAssetBase(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) value[i] = mapAssetUrls(value[i]);
    return value;
  }
  if (value && typeof value === 'object' && !(value instanceof Blob)) {
    for (const key of Object.keys(value)) value[key] = mapAssetUrls(value[key]);
  }
  return value;
}

http.interceptors.request.use((config) => {
  const token = sessionStorage.getItem('sign_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (response) => {
    if (ASSET_BASE && !(response.data instanceof Blob)) mapAssetUrls(response.data);
    return response.data;
  },
  async (error) => {
    const status = error.response?.status;
    let payload = error.response?.data;
    // 下载接口使用 responseType=blob，错误响应也需要还原成统一 JSON 提示。
    if (payload instanceof Blob) {
      try {
        payload = JSON.parse(await payload.text());
      } catch {
        payload = null;
      }
    }
    const message = payload?.msg
      || (error.code === 'ECONNABORTED' ? '请求超时，请稍后重试' : '无法连接服务器');
    if (status === 401 && !error.config?.url?.includes('/auth/login')) {
      window.dispatchEvent(new Event('auth-expired'));
    }
    const normalizedError = new Error(message);
    normalizedError.data = payload?.data;
    return Promise.reject(normalizedError);
  },
);
