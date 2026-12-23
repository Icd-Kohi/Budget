import { t, language } from '../lib/i18n.js';
import { useMemo, useState } from 'react';
import { api } from '../api.js';
import {
  DISCOUNT_OPTIONS,
  STATUS_OPTIONS,
  addDaysISO,
  blankToNull,
  formatDecimalInput,
  formatMoney,
  parseDecimal,
  todayISO,
} from '../lib/format.js';
import { prepareQuotePreview, validateQuoteForm } from '../lib/quote.js';
import Field from './Field.jsx';
import { useGuard } from '../lib/guard';
import QuotePreview from './QuotePreview.jsx';
import StatusBadge from './StatusBadge.jsx';
import { IconArrowDown, IconArrowLeft, IconArrowUp, IconPlus, IconTrash } from './Icons.jsx';

let itemKeySequence = 0;

function nextItemKey() {
  itemKeySequence += 1;
  return `item-${itemKeySequence}`;
}

function blankItem(overrides = {}) {
  return {
    key: nextItemKey(),
    serviceId: null,
    title: '',
    description: '',
    unit: null,
    quantity: '1',
    unitPrice: '',
    ...overrides,
  };
}

function formFromQuote(quote) {
  const items = (quote.items || []).map((item) => ({
    key: nextItemKey(),
    serviceId: item.serviceId ?? null,
    title: item.title ?? '',
    description: item.description ?? '',
    unit: item.unit ?? '',
    quantity: formatDecimalInput(item.quantity),
    unitPrice: formatDecimalInput(item.unitPrice),
  }));

  return {
    title: quote.title ?? '',
    status: quote.status ?? 'RASCUNHO',
    issueDate: quote.issueDate ?? todayISO(),
    validUntil: quote.validUntil ?? '',
    clientId: quote.clientId ? String(quote.clientId) : '',
    clientName: quote.clientName ?? '',
    clientContactName: quote.clientContactName ?? '',
    clientDocument: quote.clientDocument ?? '',
    clientEmail: quote.clientEmail ?? '',
    clientPhone: quote.clientPhone ?? '',
    clientCity: quote.clientCity ?? '',
    clientAddress: quote.clientAddress ?? '',
    discountType: quote.discountType ?? 'NONE',
    discountValue: formatDecimalInput(quote.discountValue ?? 0),
    paymentTerms: quote.paymentTerms ?? '',
    conditions: quote.conditions ?? '',
    notes: quote.notes ?? '',
    items: items.length ? items : [blankItem()],
  };
}

function newForm(studio) {
  const issueDate = todayISO();
  const validityDays = Number(studio?.defaultValidityDays) || 15;
  return {
    title: '',
    status: 'RASCUNHO',
    issueDate,
    validUntil: addDaysISO(issueDate, validityDays),
    clientId: '',
    clientName: '',
    clientContactName: '',
    clientDocument: '',
    clientEmail: '',
    clientPhone: '',
    clientCity: '',
    clientAddress: '',
    discountType: 'NONE',
    discountValue: '',
    paymentTerms: '',
    conditions: studio?.defaultConditions ?? '',
    notes: '',
    items: [blankItem()],
  };
}

export default function QuoteEditor({
  onOpenStudio,
  initialQuote,
  draft,
  studio,
  clients,
  services,
  onCancel: close,
  onSaved,
  onReload,
}) {
  const isNew = !initialQuote;
  const [values, setForm] = useState(() =>
    initialQuote || draft ? formFromQuote(initialQuote || draft) : newForm(studio),
  );
  // Localize only untouched defaults. Typed and saved units belong to the document.
  const form = useMemo(
    () => ({
      ...values,
      items: values.items.map((item) => (item.unit === null ? { ...item, unit: t('projeto') } : item)),
    }),
    [values, language],
  );
  const [preview, setPreview] = useState(false);
  const [catalogPick, setCatalogPick] = useState('');
  const [saving, setSaving] = useState(false);
  const onCancel = useGuard(values, saving, close, !!draft);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const validationErrors = useMemo(() => {
    const errors = submitted ? validateQuoteForm(form) : {};
    for (const [key, message] of Object.entries(submitError?.fields || {})) {
      const field = key.replace(/^items\[(\d+)\]\./, (_, i) => `item-${form.items[i]?.key}-`);
      errors[field] = message;
    }
    return errors;
  }, [form, submitted, submitError]);
  const previewQuote = useMemo(
    () => prepareQuotePreview(form, { initialQuote, studio }),
    [form, initialQuote, studio, language],
  );
  const activeServices = services.filter((service) => service.active);
  const isConflict = submitError?.code === 'VERSION_CONFLICT';

  const validationMessages = Array.from(new Set(Object.values(validationErrors)));
  const serverMessages = submitError
    ? Array.from(new Set([submitError.message, ...Object.values(submitError.fields || {})]))
    : [];
  const bannerMessages = Array.from(new Set([...serverMessages, ...validationMessages])).filter(Boolean);

  const applyForm = (updater) => {
    if (saving) return;
    setForm(updater);
    setSubmitError((previous) => (previous && previous.code === 'VERSION_CONFLICT' ? previous : null));
  };

  const updateField = (name, value) => {
    applyForm((previous) => ({ ...previous, [name]: value }));
  };

  const handleIssueDateChange = (value) => {
    applyForm((previous) => {
      const next = { ...previous, issueDate: value };
      if (isNew && value) {
        next.validUntil = addDaysISO(value, Number(studio?.defaultValidityDays) || 15);
      }
      return next;
    });
  };

  const handleClientSelect = (value) => {
    if (saving) return;
    setSubmitError((previous) => (previous && previous.code === 'VERSION_CONFLICT' ? previous : null));
    if (!value) {
      setForm((previous) => ({ ...previous, clientId: '' }));
      return;
    }
    const client = clients.find((item) => String(item.id) === value);
    setForm((previous) => ({
      ...previous,
      clientId: value,
      ...(client
        ? {
            clientName: client.name || '',
            clientContactName: client.contactName || '',
            clientDocument: client.document || '',
            clientEmail: client.email || '',
            clientPhone: client.phone || '',
            clientCity: client.city || '',
            clientAddress: client.address || '',
          }
        : {}),
    }));
  };

  const addItem = (preset) => {
    applyForm((previous) => ({
      ...previous,
      items:
        preset &&
        previous.items.length === 1 &&
        !previous.items[0].title &&
        !previous.items[0].description &&
        !previous.items[0].unitPrice &&
        previous.items[0].quantity === '1' &&
        previous.items[0].unit === null
          ? [preset]
          : [...previous.items, preset || blankItem()],
    }));
  };

  const addFromCatalog = (serviceIdValue) => {
    setCatalogPick('');
    if (!serviceIdValue) {
      return;
    }
    const service = services.find((item) => String(item.id) === serviceIdValue);
    if (!service) {
      return;
    }
    addItem(
      blankItem({
        serviceId: service.id,
        title: service.name,
        description: service.description || '',
        unit: service.unit || '',
        unitPrice: formatDecimalInput(service.defaultPrice ?? 0),
      }),
    );
  };

  const updateItem = (key, patch) => {
    applyForm((previous) => ({
      ...previous,
      items: previous.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }));
  };

  const handleItemServiceChange = (key, value) => {
    if (!value) {
      updateItem(key, { serviceId: null });
      return;
    }
    const service = services.find((item) => String(item.id) === value);
    if (!service) {
      return;
    }
    updateItem(key, {
      serviceId: service.id,
      title: service.name,
      description: service.description || '',
      unit: service.unit || '',
      unitPrice: formatDecimalInput(service.defaultPrice ?? 0),
    });
  };

  const removeItem = (key) => {
    if (!confirm(t('Remover este item do orçamento?'))) return;
    applyForm((previous) => ({
      ...previous,
      items: previous.items.filter((item) => item.key !== key),
    }));
  };

  const moveItem = (index, direction) => {
    applyForm((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.items.length) {
        return previous;
      }
      const items = [...previous.items];
      [items[index], items[target]] = [items[target], items[index]];
      return { ...previous, items };
    });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const showErrors = () =>
      requestAnimationFrame(() =>
        document.querySelector('.editor-body .form-alert')?.scrollIntoView({ block: 'start' }),
      );
    setSubmitted(true);
    setSubmitError(null);

    const errors = validateQuoteForm(form);
    if (Object.keys(errors).length > 0) {
      showErrors();
      return;
    }

    const payload = {
      title: form.title.trim(),
      status: form.status,
      issueDate: form.issueDate,
      validUntil: form.validUntil,
      clientId: form.clientId ? Number(form.clientId) : null,
      clientName: form.clientName.trim(),
      clientContactName: blankToNull(form.clientContactName),
      clientDocument: blankToNull(form.clientDocument),
      clientEmail: blankToNull(form.clientEmail),
      clientPhone: blankToNull(form.clientPhone),
      clientCity: blankToNull(form.clientCity),
      clientAddress: blankToNull(form.clientAddress),
      discountType: form.discountType,
      discountValue: form.discountType === 'NONE' ? 0 : parseDecimal(form.discountValue) || 0,
      paymentTerms: blankToNull(form.paymentTerms),
      conditions: blankToNull(form.conditions),
      notes: blankToNull(form.notes),
      version: isNew ? null : initialQuote.version,
      items: form.items.map((item) => ({
        serviceId: item.serviceId ?? null,
        title: item.title.trim(),
        description: blankToNull(item.description),
        unit: item.unit.trim(),
        quantity: parseDecimal(item.quantity),
        unitPrice: parseDecimal(item.unitPrice),
      })),
    };

    setSaving(true);
    try {
      const saved = isNew
        ? await api.createQuote(payload)
        : await api.updateQuote(initialQuote.id, payload);
      onSaved(saved, isNew);
    } catch (error) {
      showErrors();
      setSubmitError({
        message: error.message || t('Não foi possível salvar o orçamento.'),
        fields: error.fields || {},
        code: error.code,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`editor-stage ${preview ? 'show-preview' : ''}`}>
      <button className="mobile toggle" onClick={() => setPreview(!preview)}>
        {preview ? t('Voltar à edição') : t('Ver prévia')}
      </button>
      <div className="editor-pane">
        <header className="editor-toolbar">
          <button type="button" className="button button-ghost" onClick={onCancel} disabled={saving}>
            <IconArrowLeft />
            {t('Registro')}
          </button>
          <div className="editor-heading">
            <h1>
              {draft ? t('Duplicar orçamento') : isNew ? t('Novo orçamento') : t('Editar orçamento')}
            </h1>
            <strong>{formatMoney(previewQuote.total)}</strong>
          </div>
          <div className="editor-actions">
            <button type="button" className="button" onClick={onCancel} disabled={saving}>
              {t('Cancelar')}
            </button>
            <button type="submit" form="quote-form" className="button button-primary" disabled={saving}>
              {saving ? t('Salvando…') : isNew ? t('Salvar orçamento') : t('Salvar alterações')}
            </button>
          </div>
        </header>

        <div className="editor-body">
          <form
            id="quote-form"
            className="editor-form"
            onSubmit={handleSubmit}
            noValidate
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault();
                e.currentTarget.requestSubmit();
              }
            }}
          >
            {isNew && studio && !studio.name && (
              <p className="dialog-note">
                <button type="button" className="button button-small" onClick={onOpenStudio}>
                  {t('Configurar estúdio')}
                </button>{' '}
                {t('para incluir seus dados neste orçamento.')}
              </p>
            )}
            {bannerMessages.length > 0 && (
              <div className={`form-alert ${isConflict ? 'is-conflict' : ''}`} role="alert">
                <strong>
                  {isConflict
                    ? t('Conflito de versão')
                    : submitError
                      ? t('Não foi possível salvar')
                      : t('Revise os campos antes de salvar')}
                </strong>
                <ul>
                  {bannerMessages.map((message) => (
                    <li key={message}>{t(message)}</li>
                  ))}
                </ul>
                {isConflict && initialQuote && (
                  <div className="form-alert-actions">
                    <button
                      type="button"
                      className="button button-small"
                      disabled={saving}
                      onClick={async () => {
                        if (confirm(t('Descartar as alterações locais e recarregar o orçamento?'))) {
                          setSaving(true);
                          try {
                            await onReload(initialQuote.id);
                          } finally {
                            setSaving(false);
                          }
                        }
                      }}
                    >
                      {t('Recarregar orçamento')}
                    </button>
                  </div>
                )}
              </div>
            )}

            <section className="form-section">
              <div className="form-section-head">
                <span className="section-index">01</span>
                <h2>{t('Identificação')}</h2>
                <span className="form-section-note">
                  {t('Validade padrão:')} {Number(studio?.defaultValidityDays) || 15} {t('dias')}
                </span>
              </div>
              <div className="form-grid cols-3">
                <Field
                  label={t('Título do orçamento')}
                  htmlFor="quote-title"
                  error={validationErrors.title}
                  className="span-3"
                >
                  <input
                    id="quote-title"
                    type="text"
                    value={form.title}
                    onChange={(event) => updateField('title', event.target.value)}
                    placeholder={t('Nome do projeto')}
                    maxLength={200}
                    aria-invalid={validationErrors.title ? 'true' : undefined}
                    autoFocus
                  />
                </Field>

                <Field label="Status" htmlFor="quote-status">
                  <select
                    id="quote-status"
                    value={form.status}
                    onChange={(event) => updateField('status', event.target.value)}
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {t(option.label)}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label={t('Emissão')}
                  htmlFor="quote-issue-date"
                  error={validationErrors.issueDate}
                >
                  <input
                    id="quote-issue-date"
                    type="date"
                    value={form.issueDate}
                    onChange={(event) => handleIssueDateChange(event.target.value)}
                    aria-invalid={validationErrors.issueDate ? 'true' : undefined}
                  />
                </Field>

                <Field label={t('Validade')} htmlFor="quote-valid" error={validationErrors.validUntil}>
                  <input
                    id="quote-valid"
                    type="date"
                    value={form.validUntil}
                    onChange={(event) => updateField('validUntil', event.target.value)}
                    aria-invalid={validationErrors.validUntil ? 'true' : undefined}
                  />
                </Field>
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-head">
                <span className="section-index">02</span>
                <h2>{t('Cliente')}</h2>
                <span className="form-section-note">{t('Dados gravados no orçamento')}</span>
              </div>
              <div className="form-grid cols-2">
                <Field
                  label={t('Cliente cadastrado')}
                  htmlFor="quote-client"
                  className="span-2"
                  hint={t('Selecione para preencher os campos abaixo ou digite os dados manualmente.')}
                >
                  <select
                    id="quote-client"
                    value={form.clientId}
                    onChange={(event) => handleClientSelect(event.target.value)}
                  >
                    <option value="">{t('Sem vínculo — preencher abaixo')}</option>
                    {clients.map((client) => (
                      <option key={client.id} value={String(client.id)}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label={t('Nome do cliente')}
                  htmlFor="quote-client-name"
                  error={validationErrors.clientName}
                  className="span-2"
                >
                  <input
                    id="quote-client-name"
                    type="text"
                    value={form.clientName}
                    onChange={(event) => updateField('clientName', event.target.value)}
                    maxLength={180}
                    aria-invalid={validationErrors.clientName ? 'true' : undefined}
                  />
                </Field>

                <Field label={t('Pessoa de contato')} htmlFor="quote-client-contact">
                  <input
                    id="quote-client-contact"
                    type="text"
                    value={form.clientContactName}
                    onChange={(event) => updateField('clientContactName', event.target.value)}
                    maxLength={160}
                  />
                </Field>

                <Field label={t('CNPJ / CPF')} htmlFor="quote-client-document">
                  <input
                    id="quote-client-document"
                    type="text"
                    value={form.clientDocument}
                    onChange={(event) => updateField('clientDocument', event.target.value)}
                    maxLength={40}
                  />
                </Field>

                <Field
                  label={t('E-mail')}
                  htmlFor="quote-client-email"
                  error={validationErrors.clientEmail}
                >
                  <input
                    id="quote-client-email"
                    type="email"
                    value={form.clientEmail}
                    onChange={(event) => updateField('clientEmail', event.target.value)}
                    maxLength={160}
                    aria-invalid={validationErrors.clientEmail ? 'true' : undefined}
                  />
                </Field>

                <Field label={t('Telefone')} htmlFor="quote-client-phone">
                  <input
                    id="quote-client-phone"
                    type="text"
                    value={form.clientPhone}
                    onChange={(event) => updateField('clientPhone', event.target.value)}
                    maxLength={60}
                  />
                </Field>

                <Field label={t('Cidade')} htmlFor="quote-client-city">
                  <input
                    id="quote-client-city"
                    type="text"
                    value={form.clientCity}
                    onChange={(event) => updateField('clientCity', event.target.value)}
                    maxLength={120}
                  />
                </Field>

                <Field label={t('Endereço')} htmlFor="quote-client-address">
                  <input
                    id="quote-client-address"
                    type="text"
                    value={form.clientAddress}
                    onChange={(event) => updateField('clientAddress', event.target.value)}
                  />
                </Field>
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-head">
                <span className="section-index">03</span>
                <h2>{t('Itens')}</h2>
                <span className="form-section-note">
                  {form.items.length} {form.items.length === 1 ? 'item' : t('itens')}
                </span>
              </div>

              <div className="items-toolbar">
                <label className="catalog-add" htmlFor="catalog-pick">
                  <span>{t('Adicionar do catálogo')}</span>
                  <select
                    id="catalog-pick"
                    disabled={!activeServices.length}
                    value={catalogPick}
                    onChange={(event) => addFromCatalog(event.target.value)}
                  >
                    <option value="">
                      {activeServices.length ? t('Escolher serviço…') : t('Nenhum serviço ativo')}
                    </option>
                    {activeServices.map((service) => (
                      <option key={service.id} value={String(service.id)}>
                        {service.name} — {formatMoney(service.defaultPrice)} / {service.unit}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="button button-small" onClick={() => addItem()}>
                  <IconPlus />
                  {t('Item livre')}
                </button>
              </div>

              {validationErrors.items && (
                <p className="field-error items-error" role="alert">
                  {t(validationErrors.items)}
                </p>
              )}

              {form.items.length === 0 ? (
                <div className="items-empty">
                  {t('Nenhum item no orçamento. Adicione do catálogo ou crie um item livre.')}
                </div>
              ) : (
                <div className="item-list">
                  {form.items.map((item, index) => {
                    const previewItem = previewQuote.items[index];
                    const prefix = `item-${item.key}`;
                    return (
                      <article className="item-card" key={item.key}>
                        <header className="item-head">
                          <div className="item-number">
                            <span>Item</span>
                            <strong>{String(index + 1).padStart(2, '0')}</strong>
                          </div>
                          <div className="item-service">
                            <label htmlFor={`${prefix}-service`}>{t('Serviço do catálogo')}</label>
                            <select
                              id={`${prefix}-service`}
                              value={item.serviceId ? String(item.serviceId) : ''}
                              onChange={(event) => handleItemServiceChange(item.key, event.target.value)}
                            >
                              <option value="">{t('Item livre')}</option>
                              {services.map((service) => (
                                <option key={service.id} value={String(service.id)}>
                                  {service.name}
                                  {service.active ? '' : t(' (inativo)')}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="item-actions">
                            <button
                              type="button"
                              className="icon-button"
                              onClick={() => moveItem(index, -1)}
                              disabled={index === 0}
                              aria-label={t('Mover item {} para cima', index + 1)}
                              title={t('Mover para cima')}
                            >
                              <IconArrowUp width={14} height={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button"
                              onClick={() => moveItem(index, 1)}
                              disabled={index === form.items.length - 1}
                              aria-label={t('Mover item {} para baixo', index + 1)}
                              title={t('Mover para baixo')}
                            >
                              <IconArrowDown width={14} height={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-button is-danger"
                              onClick={() => removeItem(item.key)}
                              aria-label={t('Remover item {}', index + 1)}
                              title={t('Remover item')}
                            >
                              <IconTrash width={14} height={14} />
                            </button>
                          </div>
                        </header>

                        <div className="form-grid cols-2 item-grid">
                          <Field
                            label={t('Título do item')}
                            htmlFor={`${prefix}-title`}
                            error={validationErrors[`${prefix}-title`]}
                          >
                            <input
                              id={`${prefix}-title`}
                              type="text"
                              value={item.title}
                              onChange={(event) => updateItem(item.key, { title: event.target.value })}
                              maxLength={200}
                              aria-invalid={validationErrors[`${prefix}-title`] ? 'true' : undefined}
                            />
                          </Field>

                          <Field
                            label={t('Unidade')}
                            htmlFor={`${prefix}-unit`}
                            error={validationErrors[`${prefix}-unit`]}
                          >
                            <input
                              id={`${prefix}-unit`}
                              type="text"
                              value={item.unit}
                              onChange={(event) => updateItem(item.key, { unit: event.target.value })}
                              maxLength={40}
                              aria-invalid={validationErrors[`${prefix}-unit`] ? 'true' : undefined}
                            />
                          </Field>

                          <Field
                            label={t('Descrição')}
                            htmlFor={`${prefix}-description`}
                            className="span-2"
                          >
                            <textarea
                              id={`${prefix}-description`}
                              rows={2}
                              value={item.description}
                              onChange={(event) =>
                                updateItem(item.key, { description: event.target.value })
                              }
                            />
                          </Field>

                          <Field
                            label={t('Quantidade')}
                            htmlFor={`${prefix}-quantity`}
                            error={validationErrors[`${prefix}-quantity`]}
                          >
                            <input
                              id={`${prefix}-quantity`}
                              type="text"
                              inputMode="decimal"
                              value={item.quantity}
                              onChange={(event) =>
                                updateItem(item.key, { quantity: event.target.value })
                              }
                              aria-invalid={validationErrors[`${prefix}-quantity`] ? 'true' : undefined}
                            />
                          </Field>

                          <Field
                            label={t('Valor unitário (R$)')}
                            htmlFor={`${prefix}-price`}
                            error={validationErrors[`${prefix}-unitPrice`]}
                          >
                            <input
                              id={`${prefix}-price`}
                              type="text"
                              inputMode="decimal"
                              value={item.unitPrice}
                              onChange={(event) =>
                                updateItem(item.key, { unitPrice: event.target.value })
                              }
                              placeholder={t('0,00')}
                              aria-invalid={validationErrors[`${prefix}-unitPrice`] ? 'true' : undefined}
                            />
                          </Field>
                        </div>

                        <footer className="item-foot">
                          <span>{t('Subtotal do item')}</span>
                          <strong>{formatMoney(previewItem?.lineTotal ?? 0)}</strong>
                        </footer>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="form-section">
              <div className="form-section-head">
                <span className="section-index">04</span>
                <h2>{t('Desconto')}</h2>
              </div>
              <div className="form-grid cols-2">
                <Field label={t('Tipo de desconto')} htmlFor="quote-discount-type">
                  <select
                    id="quote-discount-type"
                    value={form.discountType}
                    onChange={(event) => updateField('discountType', event.target.value)}
                  >
                    {DISCOUNT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {t(option.label)}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field
                  label={t('Valor do desconto')}
                  htmlFor="quote-discount-value"
                  error={validationErrors.discountValue}
                  hint={
                    form.discountType === 'PERCENT'
                      ? t('Percentual aplicado sobre o subtotal.')
                      : form.discountType === 'FIXED'
                        ? t('Valor abatido do subtotal.')
                        : t('Nenhum desconto aplicado.')
                  }
                >
                  <input
                    id="quote-discount-value"
                    type="text"
                    inputMode="decimal"
                    value={form.discountValue}
                    onChange={(event) => updateField('discountValue', event.target.value)}
                    disabled={form.discountType === 'NONE'}
                    placeholder={t('0,00')}
                    aria-invalid={validationErrors.discountValue ? 'true' : undefined}
                  />
                </Field>
              </div>
            </section>

            <section className="form-section">
              <div className="form-section-head">
                <span className="section-index">05</span>
                <h2>{t('Condições e observações')}</h2>
              </div>
              <div className="form-grid cols-2">
                <Field label={t('Condições de pagamento')} htmlFor="quote-payment" className="span-2">
                  <textarea
                    id="quote-payment"
                    rows={3}
                    value={form.paymentTerms}
                    onChange={(event) => updateField('paymentTerms', event.target.value)}
                    placeholder={t(
                      'Ex.: 50% na aprovação do orçamento e 50% na entrega dos arquivos finais.',
                    )}
                  />
                </Field>

                <Field label={t('Condições gerais')} htmlFor="quote-conditions" className="span-2">
                  <textarea
                    id="quote-conditions"
                    rows={4}
                    value={form.conditions}
                    onChange={(event) => updateField('conditions', event.target.value)}
                    placeholder={t('Ex.: Inclui até duas rodadas de revisão por etapa.')}
                  />
                </Field>

                <Field label={t('Observações')} htmlFor="quote-notes" className="span-2">
                  <textarea
                    id="quote-notes"
                    rows={3}
                    value={form.notes}
                    onChange={(event) => updateField('notes', event.target.value)}
                    placeholder={t('Ex.: Prazo de entrega ou informações de acompanhamento.')}
                  />
                </Field>
              </div>
            </section>

            <div className="editor-bottom-actions">
              <button type="button" className="button" onClick={onCancel} disabled={saving}>
                {t('Cancelar')}
              </button>
              <button type="submit" className="button button-primary" disabled={saving}>
                {saving ? t('Salvando…') : isNew ? t('Salvar orçamento') : t('Salvar alterações')}
              </button>
            </div>
          </form>
        </div>
      </div>

      <aside className="editor-preview preview-pane">
        <header className="preview-toolbar">
          <div>
            <p className="eyebrow">{t('Prévia ao vivo')}</p>
            <p className="preview-sub">A4 · {isNew ? t('documento em edição') : initialQuote.code}</p>
          </div>
          <StatusBadge status={form.status} />
        </header>
        <div className="preview-scroll">
          <div className="paper-wrap">
            <QuotePreview
              quote={previewQuote}
              footerNote={studio?.footerNote}
              logoPng={studio?.logoPng}
            />
          </div>
        </div>
      </aside>
    </div>
  );
}
