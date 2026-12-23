import { t, language } from '../lib/i18n.js';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import ProposalRegister from '../components/ProposalRegister.jsx';
import QuoteEditor from '../components/QuoteEditor.jsx';
import QuotePreview from '../components/QuotePreview.jsx';
import { IconDownload, IconPencil, IconTrash } from '../components/Icons.jsx';
import { duplicateDraft } from '../lib/quote';
import { Arrow } from '../components/PublicNav';

function PreviewSkeleton() {
  return (
    <div className="paper-skeleton" aria-hidden="true">
      <div className="paper-skeleton-head">
        <div className="skeleton skeleton-logo" />
        <div className="paper-skeleton-heading">
          <div className="skeleton skeleton-line w-30" />
          <div className="skeleton skeleton-line w-80 tall" />
          <div className="skeleton skeleton-line w-50" />
        </div>
      </div>
      <div className="skeleton skeleton-line w-100" />
      <div className="paper-skeleton-columns">
        <div className="skeleton skeleton-block" />
        <div className="skeleton skeleton-block" />
      </div>
      <div className="skeleton skeleton-line w-100 tall" />
      {[0, 1, 2, 3, 4].map((item) => (
        <div className="skeleton skeleton-line w-90" key={item} />
      ))}
      <div className="paper-skeleton-totals">
        <div className="skeleton skeleton-line w-100" />
        <div className="skeleton skeleton-line w-80" />
        <div className="skeleton skeleton-line w-100 tall" />
      </div>
    </div>
  );
}

export default function ProposalsPage({ studio, showToast, onOpenStudio }) {
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [documentOpen, view] = useState(false);
  const size = 12;
  const afterSave = useRef(null);
  const [quotes, setQuotes] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [detailRetryTick, setDetailRetryTick] = useState(0);

  const [clients, setClients] = useState([]);
  const [services, setServices] = useState([]);

  const [mode, setMode] = useState('register');
  const [editorQuote, setEditorQuote] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setListLoading(true);
    setListError(null);

    const focusId = afterSave.current;
    const delay = search && !focusId ? 160 : 0;
    const timer = window.setTimeout(() => {
      api
        .quotePage({ search, status: statusFilter, page, size, focusId })
        .then(({ items: data, total, page: current }) => {
          if (!active) {
            return;
          }
          setQuotes(data);
          setTotal(total);
          setPage(current);
          afterSave.current = null;
          if (!data.length || (focusId && !data.some((q) => q.id === focusId))) view(false);
          setDetail((prev) =>
            data.some((q) => q.id === prev?.id && q.version === prev.version) ? prev : null,
          );
          setListLoading(false);
          setSelectedId((previous) => {
            if (previous && data.some((quote) => quote.id === previous)) {
              return previous;
            }
            return data.length ? data[0].id : null;
          });
        })
        .catch((error) => {
          if (!active) {
            return;
          }
          setListError(error.message || t('Não foi possível carregar os orçamentos.'));
          setQuotes([]);
          setSelectedId(null);
          view(false);
          setListLoading(false);
        });
    }, delay);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, statusFilter, refreshTick, page]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailLoading(false);
      setDetailError(null);
      return undefined;
    }
    if (detail && detail.id === selectedId) {
      setDetailLoading(false);
      setDetailError(null);
      return undefined;
    }

    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    api
      .getQuote(selectedId)
      .then((quote) => {
        if (!active) {
          return;
        }
        setDetail(quote);
        setDetailLoading(false);
      })
      .catch((error) => {
        if (!active) {
          return;
        }
        setDetail(null);
        setDetailError(error.message || t('Não foi possível carregar o orçamento.'));
        setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, detailRetryTick, quotes]);

  useEffect(() => {
    let active = true;
    Promise.all([api.listClients(), api.listServices()])
      .then(([clientList, serviceList]) => {
        if (!active) {
          return;
        }
        setClients(clientList);
        setServices(serviceList);
      })
      .catch(() => {
        if (active) {
          showToast(t('Não foi possível carregar clientes e serviços para a edição.'), 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [showToast]);

  const selectedSummary = quotes.find((quote) => quote.id === selectedId) || null;
  const activeDetail = detail && detail.id === selectedId ? detail : null;

  const openNew = () => {
    if (!studio) {
      showToast(t('Aguarde o carregamento dos dados do estúdio.'), 'error');
      return;
    }
    setEditorQuote(null);
    setMode('editor');
  };

  const handleSelect = (id) => {
    view(true);
    if (id === selectedId) {
      return;
    }
    setDetailError(null);
    setDetailLoading(true);
    setSelectedId(id);
  };

  const openEdit = () => {
    if (!activeDetail || detailLoading) {
      return;
    }
    setEditorQuote(activeDetail);
    setMode('editor');
  };

  const handleSaved = (saved, wasNew) => {
    afterSave.current = saved.id;
    if (wasNew) {
      setPage(1);
      setSearch('');
      setStatusFilter('');
    }
    view(true);
    setDetail(saved);
    setEditorQuote(null);
    setSelectedId(saved.id);
    setMode('register');
    setRefreshTick((tick) => tick + 1);
    showToast(wasNew ? t('Orçamento criado.') : t('Orçamento atualizado.'));
  };

  const reloadEditorQuote = async (id) => {
    try {
      const fresh = await api.getQuote(id);
      setEditorQuote(fresh);
      setDetail(fresh);
      setRefreshTick((tick) => tick + 1);
      showToast(t('Orçamento recarregado com a versão mais recente.'));
    } catch (error) {
      showToast(error.message || t('Não foi possível recarregar o orçamento.'), 'error');
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeDetail || pdfBusy) return;
    setPdfBusy(true);
    try {
      // Load the PDF toolkit only when someone actually exports a document.
      const { downloadQuotePdf } = await import('../lib/pdf.js');
      await downloadQuotePdf(activeDetail, {
        footerNote: studio?.footerNote,
        logoPng: studio?.logoPng,
        english: language === 'en',
      });
    } catch (error) {
      showToast(error?.message || t('Não foi possível gerar o PDF.'), 'error');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete || deleting) {
      return;
    }
    setDeleting(true);
    try {
      await api.deleteQuote(confirmDelete.id);
      view(false);
      setConfirmDelete(null);
      setDetail(null);
      setSelectedId((previous) => (previous === confirmDelete.id ? null : previous));
      setRefreshTick((tick) => tick + 1);
      showToast(t('Orçamento {} excluído.', confirmDelete.code));
    } catch (error) {
      setConfirmDelete(null);
      showToast(error.message || t('Não foi possível excluir o orçamento.'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      {mode === 'editor' && (
        <QuoteEditor
          onOpenStudio={onOpenStudio}
          key={editorQuote ? `${editorQuote.id}-${editorQuote.version}` : 'new'}
          initialQuote={editorQuote?.id ? editorQuote : null}
          draft={editorQuote && !editorQuote.id ? editorQuote : null}
          studio={studio}
          clients={clients}
          services={services}
          onCancel={() => {
            setMode('register');
            setEditorQuote(null);
          }}
          onSaved={handleSaved}
          onReload={reloadEditorQuote}
        />
      )}
      <div
        hidden={mode === 'editor'}
        className={`workspace-split ${documentOpen ? 'document-open' : ''}`}
      >
        <ProposalRegister
          quotes={quotes}
          page={page}
          total={total}
          size={size}
          onPage={setPage}
          loading={listLoading}
          error={listError}
          search={search}
          onSearchChange={(v) => {
            afterSave.current = null;
            setSearch(v);
            setPage(1);
          }}
          statusFilter={statusFilter}
          onStatusChange={(v) => {
            afterSave.current = null;
            setStatusFilter(v);
            setPage(1);
          }}
          selectedId={selectedId}
          onSelect={handleSelect}
          onNew={openNew}
          onRetry={() => setRefreshTick((tick) => tick + 1)}
        />

        <section className="preview-pane" aria-label={t('Prévia do orçamento selecionado')}>
          <button className="mobile back" onClick={() => view(false)}>
            <Arrow angle={180} />
            {t('Orçamentos')}
          </button>
          {selectedSummary ? (
            <>
              <header className="preview-toolbar">
                <div>
                  <p className="eyebrow">{t('Prévia')}</p>
                  <p className="preview-sub">
                    A4 · {selectedSummary.code} {t('· versão')} {selectedSummary.version}
                  </p>
                </div>
                <div className="preview-actions">
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={handleDownloadPdf}
                    disabled={!activeDetail || detailLoading || pdfBusy}
                    aria-busy={pdfBusy || undefined}
                  >
                    <IconDownload />
                    {pdfBusy ? t('Gerando PDF…') : t('Baixar PDF')}
                  </button>
                  <button
                    type="button"
                    className="button"
                    onClick={openEdit}
                    disabled={!activeDetail || detailLoading}
                  >
                    <IconPencil />
                    {t('Editar')}
                  </button>
                  <button
                    className="button"
                    disabled={!activeDetail || !studio || detailLoading}
                    onClick={() => {
                      setEditorQuote(duplicateDraft(activeDetail, studio));
                      setMode('editor');
                    }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      aria-hidden="true"
                    >
                      <rect x="8" y="8" width="13" height="13" rx="2" />
                      <path d="M5 16H3V3h13v2" />
                    </svg>
                    {t('Duplicar')}
                    <span className="sr"> {t('orçamento')}</span>
                  </button>
                  <button
                    type="button"
                    className="icon-button is-danger"
                    aria-label={t('Excluir orçamento')}
                    title={t('Excluir orçamento')}
                    onClick={() => setConfirmDelete(selectedSummary)}
                  >
                    <IconTrash />
                  </button>
                </div>
              </header>

              <div className="preview-scroll" key={selectedId}>
                {detailError ? (
                  <div className="preview-message" role="alert">
                    <p>{t(detailError)}</p>
                    <button
                      type="button"
                      className="button button-small"
                      onClick={() => setDetailRetryTick((tick) => tick + 1)}
                    >
                      {t('Tentar novamente')}
                    </button>
                  </div>
                ) : activeDetail ? (
                  <div className="paper-wrap" key={`${activeDetail.id}-${activeDetail.version}`}>
                    <QuotePreview
                      quote={activeDetail}
                      footerNote={studio?.footerNote}
                      logoPng={studio?.logoPng}
                    />
                  </div>
                ) : (
                  <PreviewSkeleton />
                )}
              </div>
            </>
          ) : (
            <div className="preview-empty">
              {listLoading ? (
                <div className="paper-wrap preview-loading-wrap">
                  <PreviewSkeleton />
                </div>
              ) : (
                <>
                  <h2>{t('Prévia do orçamento')}</h2>
                  <p>{t('Ao criar ou selecionar um orçamento, você verá o documento aqui.')}</p>
                  {studio && !studio.name && (
                    <button type="button" className="button" onClick={onOpenStudio}>
                      <IconPencil /> {t('Configurar estúdio')}
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </section>
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title={t('Excluir orçamento')}
          message={t(
            'O orçamento {} e todos os seus itens serão removidos do registro. Esta ação não pode ser desfeita.',
            confirmDelete.code,
          )}
          confirmLabel={t('Excluir orçamento')}
          danger
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setConfirmDelete(null)}
        />
      )}
    </>
  );
}
