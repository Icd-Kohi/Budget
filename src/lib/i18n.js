import english from './en.json' with { type: 'json' };

const key = 'folio.cobalt4.language';
export let language = 'pt-BR';
try {
  if (globalThis.localStorage?.getItem(key) === 'en') language = 'en';
} catch {
  // Storage may be disabled in private browsing.
}

const listeners = new Set();
export function subscribeLanguage(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function toggleLanguage() {
  language = language === 'en' ? 'pt-BR' : 'en';
  try {
    globalThis.localStorage?.setItem(key, language);
  } catch {
    // Keep the selection for this page even without storage.
  }
  listeners.forEach((listener) => listener());
}

export function t(source, value) {
  const text = language === 'en' && Object.hasOwn(english, source) ? english[source] : source;
  return value === undefined ? text : text.replace('{}', () => value);
}
