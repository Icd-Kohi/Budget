import { t } from '../lib/i18n.js';
import { useLayoutEffect, useRef } from 'react';
import { IconX } from './Icons.jsx';

export default function Modal({ title, eyebrow, size = 'md', onClose, children, footer }) {
  const panelRef = useRef(null);
  useLayoutEffect(() => {
    const previousFocus = document.activeElement;
    const panel = panelRef.current;
    panel.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const target =
      panelRef.current?.querySelector('[data-autofocus]') ||
      panelRef.current?.querySelector('input, select, textarea, button');
    target?.focus?.();

    return () => {
      panel.close();
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus?.();
    };
  }, []);

  return (
    <dialog
      ref={panelRef}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Tab') return;
        const controls = e.currentTarget.querySelectorAll(
          'button:enabled,input:enabled,select:enabled,textarea:enabled',
        );
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && e.target === first) {
          e.preventDefault();
          last.focus();
        }
        if (!e.shiftKey && e.target === last) {
          e.preventDefault();
          first.focus();
        }
      }}
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className={`modal-panel modal-${size}`}>
        <header className="modal-head">
          <div>
            {eyebrow && <p className="eyebrow">{eyebrow}</p>}
            <h2>{title}</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label={t('Fechar')}>
            <IconX />
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}
