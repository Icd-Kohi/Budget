import { language, toggleLanguage } from '../lib/i18n.js';

export default function LanguageButton() {
  const english = language === 'en';
  const label = english ? 'Switch to Brazilian Portuguese' : 'Mudar para inglês';
  return (
    <button
      type="button"
      className="language-button"
      onClick={toggleLanguage}
      title={label}
      aria-label={label}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="8" />
        <ellipse cx="10" cy="10" rx="3.5" ry="8" />
        <path d="M2 10h16" />
      </svg>
      {english ? 'PT-BR' : 'EN'}
    </button>
  );
}
