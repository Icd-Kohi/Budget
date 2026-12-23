const STORAGE_KEY = 'folio.cobalt4.session.v1';

function normalizeSession(value) {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const email = typeof value.email === 'string' ? value.email.trim() : '';
  return email ? { email } : null;
}

export function readSession() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    return normalizeSession(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveSession(email) {
  const session = normalizeSession({ email });
  if (!session) {
    return null;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // The in-memory session still works when storage is unavailable.
  }
  return session;
}

export function clearSession() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clean up when storage is unavailable.
  }
}
