import { reactive } from 'vue';
import { authApi } from '../api/index.js';

function readUser() {
  try {
    return JSON.parse(sessionStorage.getItem('sign_user') || 'null');
  } catch {
    return null;
  }
}

export const authState = reactive({
  token: sessionStorage.getItem('sign_token') || '',
  user: readUser(),
});

function saveAuth(token, user) {
  authState.token = token;
  authState.user = user;
  sessionStorage.setItem('sign_token', token);
  sessionStorage.setItem('sign_user', JSON.stringify(user));
}

export function clearAuth() {
  authState.token = '';
  authState.user = null;
  sessionStorage.removeItem('sign_token');
  sessionStorage.removeItem('sign_user');
}

export async function login(credentials) {
  const response = await authApi.login(credentials);
  saveAuth(response.data.token, response.data.user);
}

export async function refreshUser() {
  const response = await authApi.me();
  authState.user = response.data.user;
  sessionStorage.setItem('sign_user', JSON.stringify(response.data.user));
  return authState.user;
}

export function logout() {
  clearAuth();
}
