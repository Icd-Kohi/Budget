import { t } from '../lib/i18n.js';
import { useState } from 'react';
import { useGuard } from '../lib/guard';
import { api } from '../api.js';
import { blankToNull, isValidEmail } from '../lib/format.js';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

function formFromClient(client) {
  return {
    name: client?.name ?? '',
    contactName: client?.contactName ?? '',
    document: client?.document ?? '',
    email: client?.email ?? '',
    phone: client?.phone ?? '',
    city: client?.city ?? '',
    address: client?.address ?? '',
    notes: client?.notes ?? '',
  };
}

function validateClient(form) {
  const errors = {};
  if (!form.name.trim()) {
    errors.name = t('Informe o nome do cliente.');
  }
  if (!isValidEmail(form.email.trim())) {
    errors.email = t('Informe um e-mail válido.');
  }
  return errors;
}

export default function ClientFormDialog({ client, onClose: close, onSaved }) {
  const isEdit = Boolean(client?.id);
  const [form, setForm] = useState(() => formFromClient(client));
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
    const validation = validateClient(form);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      contactName: blankToNull(form.contactName),
      document: blankToNull(form.document),
      email: blankToNull(form.email),
      phone: blankToNull(form.phone),
      city: blankToNull(form.city),
      address: blankToNull(form.address),
      notes: blankToNull(form.notes),
    };

    setSaving(true);
    try {
      const saved = isEdit
        ? await api.updateClient(client.id, payload)
        : await api.createClient(payload);
      onSaved(saved);
    } catch (error) {
      setSubmitError({
        message: error.message || t('Não foi possível salvar o cliente.'),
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
      title={isEdit ? t('Editar cliente') : t('Novo cliente')}
      eyebrow={t('Caderno · clientes')}
      size="md"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>
            {t('Cancelar')}
          </button>
          <button type="submit" form="client-form" className="button button-primary" disabled={saving}>
            {saving ? t('Salvando…') : isEdit ? t('Salvar alterações') : t('Salvar cliente')}
          </button>
        </>
      }
    >
      <form id="client-form" className="dialog-form" onSubmit={handleSubmit} noValidate>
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
            label={t('Nome do cliente')}
            htmlFor="client-name"
            error={errors.name}
            className="span-2"
          >
            <input
              id="client-name"
              type="text"
              value={form.name}
              onChange={(event) => updateField('name', event.target.value)}
              maxLength={180}
              placeholder={t('Nome ou razão social')}
              aria-invalid={errors.name ? 'true' : undefined}
              data-autofocus
            />
          </Field>

          <Field label={t('Pessoa de contato')} htmlFor="client-contact" error={errors.contactName}>
            <input
              id="client-contact"
              type="text"
              value={form.contactName}
              onChange={(event) => updateField('contactName', event.target.value)}
              maxLength={160}
              placeholder={t('Nome do contato')}
              aria-invalid={errors.contactName ? 'true' : undefined}
            />
          </Field>

          <Field label={t('CNPJ / CPF')} htmlFor="client-document" error={errors.document}>
            <input
              id="client-document"
              type="text"
              value={form.document}
              onChange={(event) => updateField('document', event.target.value)}
              maxLength={40}
              aria-invalid={errors.document ? 'true' : undefined}
            />
          </Field>

          <Field label={t('E-mail')} htmlFor="client-email" error={errors.email}>
            <input
              id="client-email"
              type="email"
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              maxLength={160}
              placeholder={t('contato@cliente.com.br')}
              aria-invalid={errors.email ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Telefone')} htmlFor="client-phone" error={errors.phone}>
            <input
              id="client-phone"
              type="text"
              value={form.phone}
              onChange={(event) => updateField('phone', event.target.value)}
              maxLength={60}
              placeholder="+55 11 90000-0000"
              aria-invalid={errors.phone ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Cidade')} htmlFor="client-city" error={errors.city}>
            <input
              id="client-city"
              type="text"
              value={form.city}
              onChange={(event) => updateField('city', event.target.value)}
              maxLength={120}
              placeholder={t('Cidade, UF')}
              aria-invalid={errors.city ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Endereço')} htmlFor="client-address" error={errors.address}>
            <input
              id="client-address"
              type="text"
              value={form.address}
              onChange={(event) => updateField('address', event.target.value)}
              placeholder={t('Rua, número e bairro')}
              aria-invalid={errors.address ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Anotações')} htmlFor="client-notes" error={errors.notes} className="span-2">
            <textarea
              id="client-notes"
              rows={3}
              value={form.notes}
              onChange={(event) => updateField('notes', event.target.value)}
              placeholder={t(
                'Preferências de contato, contexto do relacionamento ou observações internas.',
              )}
              aria-invalid={errors.notes ? 'true' : undefined}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
