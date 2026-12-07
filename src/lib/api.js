import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL || '';
const TOKEN_KEY = 'dimkol.auth.token';
let webToken = null;

function getApiUrl() {
  return configuredApiUrl.trim().replace(/\/+$/, '');
}

export async function checkApiHealth() {
  const baseUrl = getApiUrl();
  if (!baseUrl) return { configured: false, connected: false };

  const response = await fetch(`${baseUrl}/index.php?route=health`);
  const payload = await response.json();
  if (!response.ok || payload.status !== 'ok' || payload.database !== 'connected') {
    throw new Error(payload.error || 'The MySQL API did not report a healthy database connection.');
  }
  return { configured: true, connected: true };
}

export async function apiRequest(route, { method = 'GET', token, body, query = {} } = {}) {
  const baseUrl = getApiUrl();
  if (!baseUrl) throw new Error('Set EXPO_PUBLIC_API_URL in .env.local to use the XAMPP API.');

  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  const search = new URLSearchParams({ route, ...query }).toString();
  const response = await fetch(`${baseUrl}/index.php?${search}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error || `API request failed (${response.status}).`);
  return payload;
}

export async function getSavedToken() {
  if (Platform.OS === 'web') return webToken;
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function saveToken(token) {
  if (Platform.OS === 'web') {
    webToken = token;
    return;
  }
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearSavedToken() {
  if (Platform.OS === 'web') {
    webToken = null;
    return;
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

export async function signIn(identity, password) {
  return apiRequest('auth/login', { method: 'POST', body: { identity, password } });
}

export async function registerAccount(account) {
  return apiRequest('auth/register', { method: 'POST', body: account });
}

export async function getSetupStatus() {
  return apiRequest('setup/status');
}

export async function initializeFarmSetup(setup) {
  return apiRequest('setup/bootstrap', { method: 'POST', body: setup });
}

export async function requestRole(token, role) {
  return apiRequest('auth/request-role', { method: 'POST', token, body: { role } });
}

export async function getRoleCatalog() {
  return apiRequest('roles');
}

export async function getAccount(token) {
  return apiRequest('auth/me', { token });
}

export async function getTeam(token, farmId) {
  return apiRequest('team', { token, query: { farm_id: String(farmId) } });
}

export async function getFarmPigs(token, farmId, status = 'active') {
  const { pigs } = await apiRequest('pigs', {
    token,
    query: { farm_id: String(farmId), status },
  });
  return pigs;
}

export async function getFarmPig(token, pigId) {
  const { pig } = await apiRequest(`pigs/${pigId}`, { token });
  return pig;
}

export async function createFarmPig(token, pig) {
  return apiRequest('pigs', { method: 'POST', token, body: pig });
}

export async function updateFarmPig(token, pigId, pig) {
  return apiRequest(`pigs/${pigId}`, { method: 'PUT', token, body: pig });
}

export async function updateFarmPigStatus(token, pigId, status, deathCause = '') {
  return apiRequest(`pigs/${pigId}/status`, {
    method: 'PATCH',
    token,
    body: { status, death_cause: deathCause },
  });
}

export async function reviewRoleRequest(token, farmId, requestId, action, assignedScope = []) {
  return apiRequest('team/role-requests', {
    method: 'POST',
    token,
    body: {
      farm_id: Number(farmId),
      request_id: Number(requestId),
      action,
      assigned_scope: assignedScope,
    },
  });
}

export async function signOut(token) {
  return apiRequest('auth/logout', { method: 'POST', token });
}
