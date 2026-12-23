import { t } from '../lib/i18n.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ServiceFormDialog from '../components/ServiceFormDialog.jsx';
import { IconPencil, IconPlus, IconSearch, IconTrash, IconX } from '../components/Icons.jsx';
import { formatMoney } from '../lib/format.js';

export default function ServicesPage({ showToast }) {
  const [services, setServices] = useState([]);
  const [search, setSearch] = useState('');
  const [onlyActive, setOnlyActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    const delay = search ? 160 : 0;
    const timer = window.setTimeout(() => {
      api
        .listServices({ search, activeOnly: onlyActive })
        .then((data) => {
          if (!active) {
            return;
          }
          setServices(data);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) {
            return;
          }
          setError(err.message || t('Não foi possível carregar o catálogo de serviços.'));
          setLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, onlyActive, refreshTick]);

  const handleSaved = (saved) => {
    const wasEdit = Boolean(dialog?.service?.id);
    setDialog(null);
    setRefreshTick((tick) => tick + 1);
    showToast(
      wasEdit ? t('Serviço {} atualizado.', saved.name) : t('Serviço {} cadastrado.', saved.name),
    );
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || deleting) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteService(confirmDelete.id);
      const removedName = confirmDelete.name;
      setConfirmDelete(null);
      setRefreshTick((tick) => tick + 1);
      showToast(t('Serviço {} excluído do catálogo.', removedName));
    } catch (err) {
      setConfirmDelete(null);
      showToast(err.message || t('Não foi possível excluir o serviço.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page-container">
      <header className="page-head">
        <div>
          <p className="eyebrow">{t('Catálogo')}</p>
          <h1>
            {t('Serviços')}
            <span className="count-badge">{services.length}</span>
          </h1>
          <p className="page-lead">
            {t(
              'Itens padronizados para montar orçamentos com agilidade. Valores, unidades e descrições podem ser ajustados em cada orçamento.',
            )}
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => setDialog({ service: null })}
        >
          <IconPlus />
          {t('Novo serviço')}
        </button>
      </header>

      <div className="page-tools">
        <div className="search-box">
          <IconSearch />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Buscar por nome, categoria ou descrição')}
            aria-label={t('Buscar serviços')}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => setSearch('')}
              aria-label={t('Limpar busca')}
            >
              <IconX width={13} height={13} />
            </button>
          )}
        </div>

        <label className="checkbox-field" htmlFor="only-active">
          <input
            id="only-active"
            type="checkbox"
            checked={onlyActive}
            onChange={(event) => setOnlyActive(event.target.checked)}
          />
          <span className="checkbox-box" aria-hidden="true" />
          <span>{t('Somente ativos')}</span>
        </label>
      </div>

      {loading && (
        <div className="entity-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((item) => (
            <div className="entity-card skeleton-card" key={item}>
              <div className="skeleton skeleton-line w-30" />
              <div className="skeleton skeleton-line w-70 tall" />
              <div className="skeleton skeleton-line w-90" />
              <div className="skeleton skeleton-line w-40" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="empty-state" role="alert">
          <h3>{t('Não foi possível carregar o catálogo.')}</h3>
          <p>{t(error)}</p>
          <button
            type="button"
            className="button button-small"
            onClick={() => setRefreshTick((tick) => tick + 1)}
          >
            {t('Tentar novamente')}
          </button>
        </div>
      )}

      {!loading && !error && services.length === 0 && (
        <div className="empty-state">
          <h3>
            {search || onlyActive ? t('Nenhum serviço encontrado.') : t('Nenhum serviço cadastrado.')}
          </h3>
          <p>
            {search || onlyActive
              ? t('Ajuste a busca ou desative o filtro de ativos para ver outros serviços.')
              : t('Cadastre serviços padrão para adicioná-los rapidamente aos orçamentos.')}
          </p>
          {!search && !onlyActive && (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setDialog({ service: null })}
            >
              <IconPlus />
              {t('Novo serviço')}
            </button>
          )}
        </div>
      )}

      {!loading && !error && services.length > 0 && (
        <div className="entity-grid">
          {services.map((service, index) => (
            <article
              className={`entity-card service-card ${service.active ? '' : 'is-inactive'}`}
              key={service.id}
              style={{ '--card-index': index }}
            >
              <header className="entity-card-head">
                <div>
                  <span className="category-tag">{service.category}</span>
                  <h2>{service.name}</h2>
                </div>
                <div className="entity-actions">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setDialog({ service })}
                    aria-label={t('Editar {}', service.name)}
                    title={t('Editar serviço')}
                  >
                    <IconPencil />
                  </button>
                  <button
                    type="button"
                    className="icon-button is-danger"
                    onClick={() => setConfirmDelete(service)}
                    aria-label={t('Excluir {}', service.name)}
                    title={t('Excluir serviço')}
                  >
                    <IconTrash />
                  </button>
                </div>
              </header>

              {service.description && <p className="entity-text">{service.description}</p>}

              <footer className="service-foot">
                <span className="service-price">
                  {formatMoney(service.defaultPrice)}
                  <small>/ {service.unit}</small>
                </span>
                {!service.active && <span className="inactive-badge">{t('Inativo')}</span>}
              </footer>
            </article>
          ))}
        </div>
      )}

      {dialog && (
        <ServiceFormDialog
          service={dialog.service}
          onClose={() => setDialog(null)}
          onSaved={handleSaved}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('Excluir serviço')}
          message={t(
            'O serviço {} sairá do catálogo. Orçamentos existentes mantêm os itens e valores gravados.',
            confirmDelete.name,
          )}
          confirmLabel={t('Excluir serviço')}
          danger
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
