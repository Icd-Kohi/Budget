import { t } from '../lib/i18n.js';
import Modal from './Modal.jsx';

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = t('Confirmar'),
  cancelLabel = t('Cancelar'),
  busy = false,
  danger = false,
  onConfirm,
  onClose,
}) {
  return (
    <Modal
      title={title}
      size="sm"
      onClose={busy ? () => {} : onClose}
      footer={
        <>
          <button
            data-autofocus
            type="button"
            className="button button-ghost"
            onClick={onClose}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button ${danger ? 'button-danger' : 'button-primary'}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? t('Aguarde…') : confirmLabel}
          </button>
        </>
      }
    >
      <p className="confirm-text">{t(message)}</p>
    </Modal>
  );
}
