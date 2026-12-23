import { t } from '../lib/i18n.js';
import { IconPlus, IconSearch, IconX } from './Icons.jsx';
import StatusBadge from './StatusBadge.jsx';
import Tabs from './Tabs';
import { Arrow } from './PublicNav';
import { formatDate, formatMoney, STATUS_OPTIONS } from '../lib/format.js';

export default function ProposalRegister({
  quotes,
  page,
  total,
  size,
  onPage,
  loading,
  error,
  search,
  onSearchChange,
  statusFilter,
  onStatusChange,
  selectedId,
  onSelect,
  onNew,
  onRetry,
}) {
  return (
    <div className="register-pane">
      <div className="register-head">
        <div className="register-title-row">
          <div>
            <p className="eyebrow">{t('Registro')}</p>
            <h1>
              {t('Orçamentos')}
              <span className="count-badge">{total}</span>
            </h1>
          </div>
          <button type="button" className="button button-primary" onClick={onNew}>
            <IconPlus />
            {t('Novo orçamento')}
          </button>
        </div>

        <div className="search-box">
          <IconSearch />
          <input
            type="text"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={t('Buscar por código, título ou cliente')}
            aria-label={t('Buscar orçamentos')}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onSearchChange('')}
              aria-label={t('Limpar busca')}
            >
              <IconX width={13} height={13} />
            </button>
          )}
        </div>

        <Tabs
          options={[{ value: '', label: t('Todas') }, ...STATUS_OPTIONS]}
          value={statusFilter}
          onChange={onStatusChange}
          label={t('Filtrar por status')}
        />
      </div>

      <div
        className="register-list"
        role="group"
        aria-label={t('Orçamentos')}
        key={`${statusFilter}-${page}-${search}`}
      >
        {loading && (
          <div className="register-skeletons" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((item) => (
              <div className="quote-skeleton" key={item}>
                <div className="skeleton skeleton-line w-30" />
                <div className="skeleton skeleton-line w-85" />
                <div className="skeleton skeleton-line w-55" />
              </div>
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="list-state" role="alert">
            <p>{t(error)}</p>
            <button type="button" className="button button-small" onClick={onRetry}>
              {t('Tentar novamente')}
            </button>
          </div>
        )}

        {!loading && !error && quotes.length === 0 && (
          <div className="list-state">
            <p className="list-state-title">
              {search || statusFilter
                ? t('Nenhum orçamento encontrado.')
                : t('Nenhum orçamento cadastrado.')}
            </p>
            <p>
              {search || statusFilter
                ? t('Ajuste a busca ou os filtros para ver outros registros.')
                : t('Crie o primeiro orçamento para começar o registro.')}
            </p>
          </div>
        )}

        {!loading &&
          !error &&
          quotes.map((quote, index) => {
            const selected = quote.id === selectedId;
            return (
              <button
                key={quote.id}
                type="button"
                aria-pressed={selected}
                className={`quote-row ${selected ? 'is-selected' : ''}`}
                style={{ '--row-index': index }}
                onClick={() => onSelect(quote.id)}
              >
                <span className="quote-row-marker" aria-hidden="true" />
                <span className="quote-row-top">
                  <span className="quote-code">{quote.code}</span>
                  <StatusBadge status={quote.status} />
                </span>
                <span className="quote-row-title">{quote.title}</span>
                <span className="quote-row-bottom">
                  <span className="quote-client">{quote.clientName}</span>
                  <span className="quote-total">{formatMoney(quote.total)}</span>
                </span>
                <span className="quote-row-meta">
                  <span>
                    {t('Validade')} {formatDate(quote.validUntil)}
                  </span>
                  <span>
                    {quote.itemCount} {quote.itemCount === 1 ? 'item' : t('itens')}
                  </span>
                </span>
              </button>
            );
          })}
      </div>
      {total > size && (
        <footer className="pagination">
          <button
            disabled={page === 1 || loading}
            aria-label={t('Página anterior')}
            onClick={() => onPage(page - 1)}
          >
            <Arrow angle={180} />
          </button>
          <span>
            {t('Página')} {page} {t('de')} {Math.ceil(total / size)}
          </span>
          <button
            disabled={page * size >= total || loading}
            aria-label={t('Próxima página')}
            onClick={() => onPage(page + 1)}
          >
            <Arrow />
          </button>
        </footer>
      )}
    </div>
  );
}
