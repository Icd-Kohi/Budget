import { t } from '../lib/i18n.js';
import { IconCheck, IconX } from './Icons.jsx';

export default function Toast({ toast, onDismiss }) {
  if (!toast) {
    return null;
  }
  const isError = toast.type === 'error';
  return (
    <div className={`toast ${isError ? 'is-error' : ''}`} role="status" aria-live="polite">
      <span className="toast-icon">
        {isError ? <IconX width={15} height={15} /> : <IconCheck width={15} height={15} />}
      </span>
      <span>{t(toast.message)}</span>
      <button type="button" className="toast-close" onClick={onDismiss} aria-label={t('Fechar aviso')}>
        <IconX width={13} height={13} />
      </button>
    </div>
  );
}
