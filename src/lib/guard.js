import { t } from './i18n.js';
import { useLayoutEffect, useRef } from 'react';
const forms = new Map();
export function canLeave() {
  const states = [...forms.values()];
  return (
    !states.some((s) => s.busy) &&
    (!states.some((s) => s.dirty) || confirm(t('Descartar as alterações não salvas?')))
  );
}
export function useGuard(form, busy, onClose, draft = false) {
  const initial = useRef(form);
  const dirty = draft || JSON.stringify(form) !== JSON.stringify(initial.current);
  useLayoutEffect(() => {
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    forms.set(initial, { dirty, busy });
    if (dirty || busy) window.addEventListener('beforeunload', warn);
    return () => {
      forms.delete(initial);
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty, busy]);
  return () => {
    if (!busy && (!dirty || confirm(t('Descartar as alterações não salvas?')))) onClose();
  };
}
