import { t, language } from '../lib/i18n.js';
import { formatDate, formatMoney, formatQuantity, statusLabel } from '../lib/format.js';

function hasText(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function Party({ label, name, children }) {
  return (
    <div className="paper-party">
      <p className="paper-label">{label}</p>
      <p className="paper-party-name">{hasText(name) ? name : '—'}</p>
      {children}
    </div>
  );
}

function PartyLine({ children }) {
  if (!hasText(children)) {
    return null;
  }
  return <p className="paper-party-line">{children}</p>;
}

function InlineContact({ first, second }) {
  if (!hasText(first) && !hasText(second)) {
    return null;
  }
  return (
    <p className="paper-party-line paper-inline">
      {hasText(first) && <span>{first}</span>}
      {hasText(first) && hasText(second) && (
        <span className="paper-sep" aria-hidden="true">
          •
        </span>
      )}
      {hasText(second) && <span>{second}</span>}
    </p>
  );
}

export default function QuotePreview({ quote, footerNote, logoPng }) {
  const PERCENT = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const items = quote.items || [];
  const hasDiscount =
    quote.discountType && quote.discountType !== 'NONE' && Number(quote.discountAmount) > 0;
  const discountLabel =
    quote.discountType === 'PERCENT'
      ? t('Desconto ({}%)', PERCENT.format(Number(quote.discountValue) || 0))
      : t('Desconto');
  const hasSections = hasText(quote.paymentTerms) || hasText(quote.conditions) || hasText(quote.notes);

  return (
    <article className="paper" aria-label={t('Prévia do orçamento em formato A4')}>
      <header className="paper-head">
        {logoPng ? (
          <img
            className="paper-logo"
            alt={t('Logotipo do estúdio')}
            src={`data:image/png;base64,${logoPng}`}
          />
        ) : (
          <div className="logo-slot" aria-label={t('Espaço reservado para o logotipo')}>
            <span>LOGO</span>
            <small>SVG</small>
          </div>
        )}
        <div className="paper-heading">
          <div className="paper-meta">
            <span>{hasText(quote.code) ? quote.code : t('Novo orçamento')}</span>
            <span className="paper-meta-sep" aria-hidden="true">
              /
            </span>
            <span>{statusLabel(quote.status)}</span>
          </div>
          <h2 className="paper-title">
            {hasText(quote.title) ? quote.title : t('Título do orçamento')}
          </h2>
          <p className="paper-dates">
            {t('Emissão:')} {formatDate(quote.issueDate)}
            <span aria-hidden="true">|</span>
            {t('Validade:')} {formatDate(quote.validUntil)}
          </p>
        </div>
      </header>

      <div className="paper-rule" aria-hidden="true" />

      <section className="paper-parties">
        <Party label={t('De / Emissor')} name={quote.issuerName}>
          <PartyLine>{quote.issuerLegalName}</PartyLine>
          <PartyLine>{quote.issuerDocument}</PartyLine>
          <PartyLine>{quote.issuerAddress}</PartyLine>
          <PartyLine>{quote.issuerCity}</PartyLine>
          <InlineContact first={quote.issuerEmail} second={quote.issuerPhone} />
          <PartyLine>{quote.issuerWebsite}</PartyLine>
        </Party>

        <Party label={t('Para / Cliente')} name={quote.clientName}>
          <PartyLine>{quote.clientContactName}</PartyLine>
          <PartyLine>{quote.clientDocument}</PartyLine>
          <PartyLine>{quote.clientAddress}</PartyLine>
          <PartyLine>{quote.clientCity}</PartyLine>
          <InlineContact first={quote.clientEmail} second={quote.clientPhone} />
        </Party>
      </section>

      <div className="paper-table-wrap">
        <table className="paper-table">
          <colgroup>
            <col className="col-desc" />
            <col className="col-qty" />
            <col className="col-unit" />
            <col className="col-price" />
            <col className="col-total" />
          </colgroup>
          <thead>
            <tr>
              <th>{t('Item / Descrição')}</th>
              <th className="num">{t('Qtd.')}</th>
              <th className="center">{t('Unid.')}</th>
              <th className="num">{t('Unitário')}</th>
              <th className="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr className="paper-empty-items">
                <td colSpan={5}>{t('Nenhum item adicionado.')}</td>
              </tr>
            )}
            {items.map((item, index) => (
              <tr key={item.key ?? item.id ?? index}>
                <td>
                  <span className="paper-item-title">
                    {hasText(item.title) ? item.title : t('Item sem título')}
                  </span>
                  {hasText(item.description) && (
                    <span className="paper-item-desc">{item.description}</span>
                  )}
                </td>
                <td className="num">{formatQuantity(item.quantity)}</td>
                <td className="center paper-unit">{hasText(item.unit) ? item.unit : '—'}</td>
                <td className="num">{formatMoney(item.unitPrice)}</td>
                <td className="num paper-item-total">{formatMoney(item.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="paper-totals" aria-label={t('Totais do orçamento')}>
        <div className="paper-total-row">
          <span>Subtotal</span>
          <span>{formatMoney(quote.subtotal)}</span>
        </div>
        {hasDiscount && (
          <div className="paper-total-row is-discount">
            <span>{discountLabel}</span>
            <span>- {formatMoney(quote.discountAmount)}</span>
          </div>
        )}
        <div className="paper-total-row is-grand">
          <span>Total</span>
          <span>{formatMoney(quote.total)}</span>
        </div>
      </section>

      {hasSections && (
        <section className="paper-sections">
          {hasText(quote.paymentTerms) && (
            <div className="paper-section">
              <p className="paper-label">{t('Condições de pagamento')}</p>
              <p>{quote.paymentTerms}</p>
            </div>
          )}
          {hasText(quote.conditions) && (
            <div className="paper-section">
              <p className="paper-label">{t('Condições gerais')}</p>
              <p>{quote.conditions}</p>
            </div>
          )}
          {hasText(quote.notes) && (
            <div className="paper-section">
              <p className="paper-label">{t('Observações')}</p>
              <p>{quote.notes}</p>
            </div>
          )}
        </section>
      )}

      <footer className="paper-footer">
        <span>{hasText(footerNote) ? footerNote : hasText(quote.code) ? quote.code : ''}</span>
        <span>{hasText(footerNote) && hasText(quote.code) ? quote.code : 'A4'}</span>
      </footer>
    </article>
  );
}
