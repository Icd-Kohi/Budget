import { t } from '../lib/i18n.js';
import { IconLogout, IconPencil } from './Icons.jsx';
import { Mark } from './PublicNav';
import LanguageButton from './LanguageButton';

const NAV_ITEMS = [
  { id: 'orcamentos', label: 'Orçamentos' },
  { id: 'clientes', label: 'Clientes' },
  { id: 'servicos', label: 'Serviços' },
];

export default function TopBar({ page, onNavigate, studio, onOpenStudio, onLogout, sessionEmail }) {
  return (
    <header className="topbar">
      <button
        type="button"
        className="brand"
        onClick={() => onNavigate('orcamentos')}
        aria-label={t('Budget - ir para orçamentos')}
      >
        <Mark />
        Budget
      </button>

      <nav className="main-nav" aria-label={t('Seções')}>
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-link ${page === item.id ? 'is-active' : ''}`}
            aria-current={page === item.id ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {t(item.label)}
          </button>
        ))}
      </nav>

      <div className="topbar-right">
        <LanguageButton />
        <button
          type="button"
          className="studio-trigger"
          onClick={onOpenStudio}
          disabled={!studio}
          aria-label={t('Editar dados do estúdio')}
          title={t('Editar dados do estúdio')}
        >
          <span className="studio-trigger-text">
            <strong>{studio ? studio.name || t('Meu estúdio') : t('Carregando…')}</strong>
          </span>
          <IconPencil />
        </button>

        <button
          type="button"
          className="topbar-logout"
          onClick={onLogout}
          aria-label={t('Sair')}
          title={sessionEmail ? t('Sair de {}', sessionEmail) : t('Sair')}
        >
          <IconLogout />
          <span>{t('Sair')}</span>
        </button>
      </div>
    </header>
  );
}
