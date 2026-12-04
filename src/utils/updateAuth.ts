/**
 * Client half of the update-endpoint guard.
 *
 * The server runs `git pull`/`git push` in these routes, so it rejects any
 * non-loopback caller without the shared token. The token lives in the
 * server's `.env` (APP_UPDATE_TOKEN) and is entered once by the operator in
 * Settings → Aktualizacje; it is stored locally, never bundled into the app.
 */

const TOKEN_KEY = 'speakflow_update_token_v1';

export function getUpdateToken(): string {
  if (typeof localStorage === 'undefined') return '';
  try {
    return String(localStorage.getItem(TOKEN_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setUpdateToken(token: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const clean = token.trim();
    if (clean) localStorage.setItem(TOKEN_KEY, clean);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage disabled — updates will require a token each time
  }
}

export function updateAuthHeaders(): Record<string, string> {
  const token = getUpdateToken();
  return token ? { 'x-app-update-token': token } : {};
}
