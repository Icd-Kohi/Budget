import { t } from '../lib/i18n.js';
import { useState } from 'react';
import PublicNav, { go, Arrow, Mark } from '../components/PublicNav';
import Ink from '../components/Ink';
import Tabs from '../components/Tabs';
import QuotePreview from '../components/QuotePreview';
import { prepareQuotePreview } from '../lib/quote';
import { todayISO, addDaysISO, formatMoney, parseDecimal } from '../lib/format';

function Calculator({ studio }) {
  const [tab, setTab] = useState('items');
  const [quantity, setQuantity] = useState(1);
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');
  const invalid =
    price !== '' &&
    (!Number.isFinite(parseDecimal(price)) ||
      parseDecimal(price) < 0 ||
      parseDecimal(price) * quantity >= 1e10);
  const [discount, setDiscount] = useState(0);
  const issueDate = todayISO();
  const quote = prepareQuotePreview(
    {
      title: title.trim() || t('Simulação'),
      status: 'RASCUNHO',
      issueDate,
      validUntil: addDaysISO(issueDate, studio?.defaultValidityDays ?? 15),
      discountType: 'PERCENT',
      discountValue: discount,
      items: [{ title, unitPrice: invalid ? '' : price, unit: t('un.'), quantity }],
    },
    { studio: { name: studio?.name } },
  );
  return (
    <section id="demo" className="demo">
      <aside>
        <p className="eyebrow">{t('->')}</p>
        <h2>{t('Simulador')}</h2>
        <p>
          {t('Informe o valor do serviço, ajuste a quantidade e confira o resultado na')}{' '}
          <button className="stamp" onClick={() => setTab('preview')}>
            {t('prévia')}
          </button>
          .
        </p>
        <small>{t('Os dados da simulação não são salvos.')}</small>
      </aside>
      <div className="example">
        <header>
          <Tabs
            options={[
              { value: 'items', label: t('Cálculo') },
              { value: 'preview', label: t('Prévia') },
            ]}
            label={t('Simulador de orçamento')}
            value={tab}
            onChange={setTab}
          />
        </header>
        {tab === 'preview' ? (
          <QuotePreview quote={{ ...quote, code: t('Simulação') }} logoPng={studio?.logoPng} />
        ) : (
          <>
            <div className="demo-row">
              <label className="field">
                <span className="field-label">{t('Serviço')}</span>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={200}
                  placeholder={t('Nome do serviço')}
                />
              </label>
              <label className="field">
                <span className="field-label">{t('Valor unitário (R$)')}</span>
                <input
                  inputMode="decimal"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder={t('0,00')}
                  aria-invalid={invalid}
                />
              </label>
              <div className="field">
                <span className="field-label">{t('Quantidade')}</span>
                <div className="step">
                  {[-1, 1].map((d) => (
                    <button
                      key={d}
                      disabled={quantity + d < 1 || quantity + d > 99}
                      aria-label={(d === 1 ? t('Aumentar') : t('Diminuir')) + t(' quantidade')}
                      onClick={() => setQuantity((q) => q + d)}
                    >
                      {d === 1 ? '+' : '−'}
                    </button>
                  ))}
                  <span>{quantity}</span>
                </div>
              </div>
              {invalid && (
                <p role="alert" className="field-error span-3">
                  {t('Revise o valor unitário e a quantidade.')}
                </p>
              )}
            </div>
            <footer>
              <label>
                {t('Desconto')}{' '}
                <select value={discount} onChange={(e) => setDiscount(Number(e.target.value))}>
                  {[0, 5, 10, 15, 20].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </select>
              </label>
              <span>
                Total{' '}
                <strong aria-live="polite">
                  <span key={quote.total}>{invalid ? '—' : formatMoney(quote.total)}</span>
                </strong>
              </span>
            </footer>
          </>
        )}
      </div>
    </section>
  );
}
export default function LandingPage({ studio, authenticated, onLogin, onOpenPanel }) {
  const label = authenticated ? t('Abrir painel') : t('Entrar'),
    action = authenticated ? onOpenPanel : onLogin;
  return (
    <div className="landing">
      <PublicNav action={action} label={label} hasContact={Boolean(studio?.email || studio?.phone)} />
      <main>
        <section className="hero">
          <div className="impression">
            <Ink />
            <h1>BUDGET</h1>
          </div>
          <p>
            {t('Crie, organize e exporte')}{' '}
            <button className="stamp" onClick={() => go('demo')}>
              {t('orçamentos em PDF')}
            </button>
            <br />
            {t('para o seu')} <em>{t('serviço.')}</em>
          </p>
          <div className="calls">
            <button className="button button-primary" onClick={action}>
              {label} <Arrow />
            </button>
            <button onClick={() => go('demo')}>
              {t('Simular')} <Arrow angle={90} />
            </button>
          </div>
        </section>
        <Calculator studio={studio} />
      </main>
      <footer id="contato">
        <Mark />
        {studio?.name || 'Budget'}
        {(studio?.email || studio?.phone) && (
          <a
            href={studio.email ? `mailto:${studio.email}` : `tel:${studio.phone.replace(/[^\d+]/g, '')}`}
          >
            {studio.email || studio.phone}
            <Arrow angle={-45} />
          </a>
        )}
      <a className="support-link" href="https://buymeacoffee.com/kohee" target="_blank" rel="noopener noreferrer">
      <img src="./buymeacoffee.svg" width="20" height="20" alt="" />
      {t('Apoie o projeto')}
      </a>
        <button onClick={() => window.scrollTo(0, 0)}>
          {t('Topo')} <Arrow angle={-90} />
        </button>
      </footer>
    </div>
  );
}
