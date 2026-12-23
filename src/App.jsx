import { t, language, subscribeLanguage } from './lib/i18n.js';
import { useSyncExternalStore } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { canLeave } from './lib/guard';
import { clearSession, readSession, saveSession } from './lib/session.js';
import StudioDialog from './components/StudioDialog.jsx';
import Toast from './components/Toast.jsx';
import TopBar from './components/TopBar.jsx';
import ClientsPage from './pages/ClientsPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ProposalsPage from './pages/ProposalsPage.jsx';
import ServicesPage from './pages/ServicesPage.jsx';

const WORKSPACE_PAGES = ['orcamentos', 'clientes', 'servicos'];
const PAGE_TITLES = {
  home: 'Budget - Orçamentos de estúdio em PDF',
  login: 'Budget - Entrar',
  orcamentos: 'Budget - Orçamentos',
  clientes: 'Budget - Clientes',
  servicos: 'Budget - Serviços',
};

function routeFromHash() {
  const raw = window.location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  if (!raw) {
    return 'home';
  }
  if (raw === 'propostas') return 'orcamentos'; // Existing bookmarks
  if (raw === 'login') {
    return 'login';
  }
  return WORKSPACE_PAGES.includes(raw) ? raw : 'home';
}

function initialRoute(session) {
  const hash = window.location.hash;
  if (!hash || hash === '#') {
    return session ? 'orcamentos' : 'home';
  }
  const route = routeFromHash();
  if (route === 'login' && session) {
    return 'orcamentos';
  }
  if (WORKSPACE_PAGES.includes(route) && !session) {
    return 'login';
  }
  return route;
}

function hashForRoute(route) {
  return route === 'home' ? '#/' : `#/${route}`;
}

function replaceHash(route) {
  const hash = hashForRoute(route);
  if (window.location.hash !== hash) {
    window.history.replaceState(null, '', hash);
  }
}

function pushHash(route) {
  const hash = hashForRoute(route);
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
}

export default function App() {
  const locale = useSyncExternalStore(subscribeLanguage, () => language);
  const [session, setSession] = useState(() => readSession());
  const [route, setRoute] = useState(() => initialRoute(readSession()));
  const [studio, setStudio] = useState(null);
  const [studioError, setStudioError] = useState(null);
  const [studioOpen, setStudioOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    replaceHash(route);
    const handleHashChange = () => {
      const next = routeFromHash();
      if (next === route) return;
      if (!canLeave()) {
        replaceHash(route);
        return;
      }
      setStudioOpen(false);
      setRoute(next);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [route]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (route === 'login' && session) {
      setRoute('orcamentos');
      replaceHash('orcamentos');
    } else if (WORKSPACE_PAGES.includes(route) && !session) {
      setRoute('login');
      replaceHash('login');
    }
  }, [route, session]);

  const effectiveRoute =
    route === 'login' && session
      ? 'orcamentos'
      : WORKSPACE_PAGES.includes(route) && !session
        ? 'login'
        : route;

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t(PAGE_TITLES[effectiveRoute] || PAGE_TITLES.orcamentos);
    document.querySelector('meta[name="description"]').content = t(
      'Budget - gestor local de orçamentos para estúdios criativos.',
    );
  }, [effectiveRoute, locale]);

  const loadStudio = useCallback(async () => {
    try {
      const profile = await api.getStudio();
      setStudio(profile);
      setStudioError(null);
    } catch (error) {
      setStudioError(error.message || t('Não foi possível carregar os dados do estúdio.'));
    }
  }, []);

  useEffect(() => {
    loadStudio();
  }, [loadStudio]);

  const navigate = useCallback((target) => {
    if (!['home', 'login', ...WORKSPACE_PAGES].includes(target)) {
      return;
    }
    setRoute(target);
    pushHash(target);
  }, []);

  const handleLogin = useCallback((email) => {
    const nextSession = saveSession(email);
    setSession(nextSession || { email });
    setRoute('orcamentos');
    pushHash('orcamentos');
  }, []);

  const handleLogout = useCallback(() => {
    if (!canLeave()) return;
    clearSession();
    setSession(null);
    setStudioOpen(false);
    setRoute('login');
    pushHash('login');
  }, []);

  const handleStudioSaved = (updated) => {
    setStudio(updated);
    setStudioError(null);
    setStudioOpen(false);
    showToast(t('Dados do estúdio atualizados.'));
  };

  const openPage = (target) => {
    if (target === route || !WORKSPACE_PAGES.includes(target) || !canLeave()) {
      return;
    }
    setRoute(target);
    pushHash(target);
  };

  if (effectiveRoute === 'home') {
    return (
      <LandingPage
        studio={studio}
        authenticated={Boolean(session)}
        onLogin={() => navigate('login')}
        onOpenPanel={() => navigate('orcamentos')}
      />
    );
  }

  if (effectiveRoute === 'login') {
    return <LoginPage onLogin={handleLogin} onHome={() => navigate('home')} />;
  }

  return (
    <div className="app-shell">
      <TopBar
        page={effectiveRoute}
        onNavigate={openPage}
        studio={studio}
        onOpenStudio={() => setStudioOpen(true)}
        onLogout={handleLogout}
        sessionEmail={session?.email}
      />

      {studioError && (
        <div className="app-banner" role="alert">
          <span>{t(studioError)}</span>
          <button type="button" className="button button-small" onClick={loadStudio}>
            {t('Tentar novamente')}
          </button>
        </div>
      )}

      <main className="app-main">
        {effectiveRoute === 'orcamentos' && (
          <ProposalsPage
            studio={studio}
            showToast={showToast}
            onOpenStudio={() => setStudioOpen(true)}
          />
        )}
        {effectiveRoute === 'clientes' && <ClientsPage showToast={showToast} />}
        {effectiveRoute === 'servicos' && <ServicesPage showToast={showToast} />}
      </main>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {studioOpen && studio && (
        <StudioDialog studio={studio} onClose={() => setStudioOpen(false)} onSaved={handleStudioSaved} />
      )}
    </div>
  );
}
