import { t } from '../lib/i18n.js';
import { useState } from 'react';
import { useGuard } from '../lib/guard';
import { api } from '../api.js';
import { blankToNull, formatDecimalInput, parseDecimal } from '../lib/format.js';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

function formFromService(service) {
  return {
    name: service?.name ?? '',
    category: service?.category ?? '',
    description: service?.description ?? '',
    unit: service?.unit ?? '',
    defaultPrice: service ? formatDecimalInput(service.defaultPrice ?? 0) : '',
    active: service?.active ?? true,
  };
}

function validateService(form) {
  const errors = {};
  if (!form.name.trim()) {
    errors.name = t('Informe o nome do serviço.');
  }
  if (!form.category.trim()) {
    errors.category = t('Informe a categoria.');
  }
  if (!form.unit.trim()) {
    errors.unit = t('Informe a unidade.');
  }
  const price = parseDecimal(form.defaultPrice);
  if (!Number.isFinite(price) || price < 0) {
    errors.defaultPrice = t('Informe um valor igual ou maior que zero.');
  }
  return errors;
}

export default function ServiceFormDialog({ service, onClose: close, onSaved }) {
  const isEdit = Boolean(service?.id);
  const [form, setForm] = useState(() => formFromService(service));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const onClose = useGuard(form, saving, close);

  const updateField = (name, value) => {
    if (saving) return;
    setForm((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => {
      if (!previous[name]) {
        return previous;
      }
      const next = { ...previous };
      delete next[name];
      return next;
    });
    setSubmitError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSubmitError(null);
    const validation = validateService(form);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      category: form.category.trim(),
      description: blankToNull(form.description),
      unit: form.unit.trim(),
      defaultPrice: parseDecimal(form.defaultPrice),
      active: Boolean(form.active),
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await api.updateService(service.id, payload)
        : await api.createService(payload);
      onSaved(saved);
    } catch (error) {
      setSubmitError({
        message: error.message || t('Não foi possível salvar o serviço.'),
        fields: error.fields || {},
      });
      if (error.fields && Object.keys(error.fields).length > 0) {
        setErrors((previous) => ({ ...previous, ...error.fields }));
      }
    } finally {
      setSaving(false);
    }
  };

  const serverMessages = submitError
    ? Array.from(new Set([submitError.message, ...Object.values(submitError.fields || {})]))
    : [];

  return (
    <Modal
      title={isEdit ? t('Editar serviço') : t('Novo serviço')}
      eyebrow={t('Catálogo · serviços')}
      size="md"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>
            {t('Cancelar')}
          </button>
          <button type="submit" form="service-form" className="button button-primary" disabled={saving}>
            {saving ? t('Salvando…') : isEdit ? t('Salvar alterações') : t('Salvar serviço')}
          </button>
        </>
      }
    >
      <form id="service-form" className="dialog-form" onSubmit={handleSubmit} noValidate>
        {serverMessages.length > 0 && (
          <div className="form-alert" role="alert">
            <strong>{t('Não foi possível salvar')}</strong>
            <ul>
              {serverMessages.map((message) => (
                <li key={message}>{t(message)}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="form-grid cols-2">
          <Field
            label={t('Nome do serviço')}
            htmlFor="service-name"
            error={errors.name}
            className="span-2"
          >
            <input
              id="service-name"
              type="text"
              value={form.name}
              onChange={(event) => updateField('name', event.target.value)}
              maxLength={180}
              placeholder={t('Nome do serviço')}
              aria-invalid={errors.name ? 'true' : undefined}
              data-autofocus
            />
          </Field>

          <Field label={t('Categoria')} htmlFor="service-category" error={errors.category}>
            <input
              id="service-category"
              type="text"
              value={form.category}
              onChange={(event) => updateField('category', event.target.value)}
              maxLength={100}
              placeholder={t('Categoria do serviço')}
              aria-invalid={errors.category ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Unidade')} htmlFor="service-unit" error={errors.unit}>
            <input
              id="service-unit"
              type="text"
              value={form.unit}
              onChange={(event) => updateField('unit', event.target.value)}
              maxLength={40}
              placeholder={t('Ex.: projeto, página, hora')}
              aria-invalid={errors.unit ? 'true' : undefined}
            />
          </Field>

          <Field
            label={t('Valor padrão (R$)')}
            htmlFor="service-price"
            error={errors.defaultPrice}
            hint={t('Pode ser ajustado em cada orçamento.')}
          >
            <input
              id="service-price"
              type="text"
              inputMode="decimal"
              value={form.defaultPrice}
              onChange={(event) => updateField('defaultPrice', event.target.value)}
              placeholder={t('0,00')}
              aria-invalid={errors.defaultPrice ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Disponibilidade')} htmlFor="service-active">
            <label className="checkbox-field" htmlFor="service-active">
              <input
                id="service-active"
                type="checkbox"
                checked={form.active}
                onChange={(event) => updateField('active', event.target.checked)}
              />
              <span className="checkbox-box" aria-hidden="true" />
              <span>{t('Ativo no catálogo')}</span>
            </label>
          </Field>

          <Field
            label={t('Descrição')}
            htmlFor="service-description"
            error={errors.description}
            className="span-2"
          >
            <textarea
              id="service-description"
              rows={4}
              value={form.description}
              onChange={(event) => updateField('description', event.target.value)}
              placeholder={t('O que está incluído no escopo padrão deste serviço.')}
              aria-invalid={errors.description ? 'true' : undefined}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
