import { t } from '../lib/i18n.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import ClientFormDialog from '../components/ClientFormDialog.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { IconPencil, IconPlus, IconSearch, IconTrash, IconX } from '../components/Icons.jsx';

export default function ClientsPage({ showToast }) {
  const [clients, setClients] = useState([]);
  const [search, setSearch] = useState('');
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
        .listClients(search)
        .then((data) => {
          if (!active) {
            return;
          }
          setClients(data);
          setLoading(false);
        })
        .catch((err) => {
          if (!active) {
            return;
          }
          setError(err.message || t('Não foi possível carregar os clientes.'));
          setLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, refreshTick]);

  const handleSaved = (saved) => {
    const wasEdit = Boolean(dialog?.client?.id);
    setDialog(null);
    setRefreshTick((tick) => tick + 1);
    showToast(
      wasEdit ? t('Cliente {} atualizado.', saved.name) : t('Cliente {} cadastrado.', saved.name),
    );
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || deleting) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteClient(confirmDelete.id);
      const removedName = confirmDelete.name;
      setConfirmDelete(null);
      setRefreshTick((tick) => tick + 1);
      showToast(t('Cliente {} excluído.', removedName));
    } catch (err) {
      setConfirmDelete(null);
      showToast(err.message || t('Não foi possível excluir o cliente.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="page-container">
      <header className="page-head">
        <div>
          <p className="eyebrow">{t('Caderno')}</p>
          <h1>
            {t('Clientes')}
            <span className="count-badge">{clients.length}</span>
          </h1>
          <p className="page-lead">
            {t(
              'Cadastros usados para preencher orçamentos. Cada orçamento guarda uma cópia dos dados do cliente no momento em que é salva.',
            )}
          </p>
        </div>
        <button
          type="button"
          className="button button-primary"
          onClick={() => setDialog({ client: null })}
        >
          <IconPlus />
          {t('Novo cliente')}
        </button>
      </header>

      <div className="page-tools">
        <div className="search-box">
          <IconSearch />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Buscar por nome, contato, e-mail ou cidade')}
            aria-label={t('Buscar clientes')}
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
      </div>

      {loading && (
        <div className="entity-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((item) => (
            <div className="entity-card skeleton-card" key={item}>
              <div className="skeleton skeleton-line w-60 tall" />
              <div className="skeleton skeleton-line w-40" />
              <div className="skeleton skeleton-line w-90" />
              <div className="skeleton skeleton-line w-70" />
            </div>
          ))}
        </div>
      )}

      {!loading && error && (
        <div className="empty-state" role="alert">
          <h3>{t('Não foi possível carregar os clientes.')}</h3>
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

      {!loading && !error && clients.length === 0 && (
        <div className="empty-state">
          <h3>{search ? t('Nenhum cliente encontrado.') : t('Nenhum cliente cadastrado.')}</h3>
          <p>
            {search
              ? t('Tente outro termo de busca ou limpe o campo para ver todos os cadastros.')
              : t('Cadastre um cliente para preencher orçamentos com mais rapidez.')}
          </p>
          {!search && (
            <button
              type="button"
              className="button button-primary"
              onClick={() => setDialog({ client: null })}
            >
              <IconPlus />
              {t('Novo cliente')}
            </button>
          )}
        </div>
      )}

      {!loading && !error && clients.length > 0 && (
        <div className="entity-grid">
          {clients.map((client, index) => (
            <article className="entity-card" key={client.id} style={{ '--card-index': index }}>
              <header className="entity-card-head">
                <div>
                  <h2>{client.name}</h2>
                  {client.contactName && <p className="entity-sub">{client.contactName}</p>}
                </div>
                <div className="entity-actions">
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => setDialog({ client })}
                    aria-label={t('Editar {}', client.name)}
                    title={t('Editar cliente')}
                  >
                    <IconPencil />
                  </button>
                  <button
                    type="button"
                    className="icon-button is-danger"
                    onClick={() => setConfirmDelete(client)}
                    aria-label={t('Excluir {}', client.name)}
                    title={t('Excluir cliente')}
                  >
                    <IconTrash />
                  </button>
                </div>
              </header>

              {(client.document || client.email || client.phone || client.city) && (
                <dl className="entity-meta">
                  {client.document && (
                    <div>
                      <dt>{t('CNPJ / CPF')}</dt>
                      <dd>{client.document}</dd>
                    </div>
                  )}
                  {client.email && (
                    <div>
                      <dt>{t('E-mail')}</dt>
                      <dd>{client.email}</dd>
                    </div>
                  )}
                  {client.phone && (
                    <div>
                      <dt>{t('Telefone')}</dt>
                      <dd>{client.phone}</dd>
                    </div>
                  )}
                  {client.city && (
                    <div>
                      <dt>{t('Cidade')}</dt>
                      <dd>{client.city}</dd>
                    </div>
                  )}
                </dl>
              )}

              {client.address && <p className="entity-text">{client.address}</p>}
              {client.notes && <p className="entity-text entity-notes">{client.notes}</p>}
            </article>
          ))}
        </div>
      )}

      {dialog && (
        <ClientFormDialog client={dialog.client} onClose={() => setDialog(null)} onSaved={handleSaved} />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t('Excluir cliente')}
          message={t(
            'O cadastro de {} será removido. Os orçamentos existentes mantêm os dados gravados do cliente.',
            confirmDelete.name,
          )}
          confirmLabel={t('Excluir cliente')}
          danger
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </div>
  );
}
