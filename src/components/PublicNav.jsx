import { t } from '../lib/i18n.js';
import { useState } from 'react';
import LanguageButton from './LanguageButton';
import { IconMenu, IconX, IconArrowLeft } from './Icons';
export function Mark() {
  return (
    <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true" fill="currentColor">
      <path d="M1 9 20 1l11 5-19 8zM1 16l6-2.6 5 2.3L25 10l6 3-19 8zM1 23l6-2.6 5 2.3L25 17l6 3-19 8z" />
    </svg>
  );
}
export function Arrow({ angle = 0 }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      style={{ transform: `rotate(${angle}deg)` }}
      stroke="currentColor"
      strokeWidth="1.8"
      fill="none"
      aria-hidden="true"
    >
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}
export const go = (id) =>
  document.getElementById(id)?.scrollIntoView({
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
export default function PublicNav({ onHome, action, label, hasContact }) {
  const [open, set] = useState(false);
  return (
    <header
      className="public-nav"
      onKeyDown={(e) => {
        if (e.key === 'Escape') set(false);
      }}
    >
      <a className="brand" href="#/" onClick={() => window.scrollTo(0, 0)}>
        <Mark />
        Budget
      </a>
      <LanguageButton />
      {onHome ? (
        <button onClick={onHome}>
          <IconArrowLeft /> {t('Início')}
        </button>
      ) : (
        <>
          <nav className={open ? 'open' : ''}>
            {[['demo', t('Simulador')], ...(hasContact ? [['contato', t('Contato')]] : [])].map(
              ([id, text]) => (
                <button
                  key={id}
                  onClick={() => {
                    set(false);
                    go(id);
                  }}
                >
                  {text}
                </button>
              ),
            )}
          </nav>
          <button className="button outline" onClick={action}>
            {label}
            <Arrow angle={-45} />
          </button>
          <button className="mobile" aria-expanded={open} aria-label="Menu" onClick={() => set(!open)}>
            {open ? <IconX /> : <IconMenu />}
          </button>
        </>
      )}
    </header>
  );
}
