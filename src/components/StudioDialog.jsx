import { t } from '../lib/i18n.js';
import { useRef, useState } from 'react';
import { prepareLogo } from '../lib/logo';
import { useGuard } from '../lib/guard';
import { api } from '../api.js';
import { blankToNull, isValidEmail } from '../lib/format.js';
import Field from './Field.jsx';
import Modal from './Modal.jsx';

function formFromStudio(studio) {
  return {
    logoPng: studio?.logoPng ?? '',
    name: studio?.name ?? '',
    legalName: studio?.legalName ?? '',
    document: studio?.document ?? '',
    email: studio?.email ?? '',
    phone: studio?.phone ?? '',
    website: studio?.website ?? '',
    address: studio?.address ?? '',
    city: studio?.city ?? '',
    defaultValidityDays: String(studio?.defaultValidityDays ?? 15),
    defaultConditions: studio?.defaultConditions ?? '',
    footerNote: studio?.footerNote ?? '',
  };
}

function validateStudio(form) {
  const errors = {};
  if (!form.name.trim()) {
    errors.name = t('Informe o nome do estúdio.');
  }
  if (!isValidEmail(form.email.trim())) {
    errors.email = t('Informe um e-mail válido.');
  }
  const validity = Number(form.defaultValidityDays);
  if (!Number.isInteger(validity) || validity < 1) {
    errors.defaultValidityDays = t('Use um número inteiro de pelo menos 1 dia.');
  } else if (validity > 365) {
    errors.defaultValidityDays = t('A validade padrão não pode passar de 365 dias.');
  }
  return errors;
}

export default function StudioDialog({ studio, onClose: close, onSaved }) {
  const [form, setForm] = useState(() => formFromStudio(studio));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileInput = useRef(null);
  const onClose = useGuard(form, saving, close);

  const chooseLogo = async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || processing || saving) return;
    setProcessing(true);
    try {
      updateField('logoPng', await prepareLogo(file));
    } catch (error) {
      setErrors((previous) => ({ ...previous, logoPng: error.message }));
    } finally {
      setProcessing(false);
    }
  };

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
    if (saving || processing) return;
    setSubmitError(null);
    const validation = validateStudio(form);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }

    const payload = {
      logoPng: form.logoPng === (studio.logoPng ?? '') ? undefined : form.logoPng,
      name: form.name.trim(),
      legalName: blankToNull(form.legalName),
      document: blankToNull(form.document),
      email: blankToNull(form.email),
      phone: blankToNull(form.phone),
      website: blankToNull(form.website),
      address: blankToNull(form.address),
      city: blankToNull(form.city),
      defaultValidityDays: Number(form.defaultValidityDays),
      defaultConditions: blankToNull(form.defaultConditions),
      footerNote: blankToNull(form.footerNote),
    };

    setSaving(true);
    try {
      const saved = await api.updateStudio(payload);
      onSaved(saved);
    } catch (error) {
      setSubmitError({
        message: error.message || t('Não foi possível salvar os dados do estúdio.'),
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
      title={t('Dados do estúdio')}
      eyebrow={t('Identidade do emissor')}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="button button-ghost" onClick={onClose} disabled={saving}>
            {t('Cancelar')}
          </button>
          <button
            type="submit"
            form="studio-form"
            className="button button-primary"
            disabled={saving || processing}
          >
            {saving ? t('Salvando…') : t('Salvar dados do estúdio')}
          </button>
        </>
      }
    >
      <form id="studio-form" className="dialog-form" onSubmit={handleSubmit} noValidate>
        <p className="dialog-note">
          {t(
            'Orçamentos salvos mantêm os dados originais do emissor. O logotipo e o rodapé atuais aparecem em todas as prévias e nos próximos PDFs.',
          )}
        </p>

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

        <p className="dialog-section-label">{t('Identidade')}</p>
        <div className="logo-control">
          <div className="logo-sample">
            {form.logoPng ? (
              <img alt={t('Prévia do logotipo')} src={`data:image/png;base64,${form.logoPng}`} />
            ) : (
              <span>LOGO / SVG</span>
            )}
          </div>
          <div>
            <div className="logo-actions">
              <input
                type="file"
                hidden
                aria-label={t('Arquivo do logotipo')}
                ref={fileInput}
                accept="image/png,image/jpeg,image/svg+xml"
                onChange={chooseLogo}
              />
              <button
                type="button"
                className="button button-small"
                disabled={processing || saving}
                onClick={() => fileInput.current.click()}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M4 15v5h16v-5M12 16V4m-6 6 6-6 6 6" />
                </svg>
                {processing
                  ? t('Processando…')
                  : form.logoPng
                    ? t('Trocar logotipo')
                    : t('Enviar logotipo')}
              </button>
              {form.logoPng && (
                <button
                  type="button"
                  disabled={processing || saving}
                  onClick={() => updateField('logoPng', '')}
                >
                  {t('Remover')}
                </button>
              )}
            </div>
            <p className="field-hint">{t('PNG, JPG ou SVG · até 2 MB')}</p>
            {errors.logoPng && (
              <p className="field-error" role="alert">
                {t(errors.logoPng)}
              </p>
            )}
          </div>
        </div>
        <div className="form-grid cols-2">
          <Field
            label={t('Nome do estúdio')}
            htmlFor="studio-name"
            error={errors.name}
            className="span-2"
          >
            <input
              id="studio-name"
              type="text"
              value={form.name}
              onChange={(event) => updateField('name', event.target.value)}
              maxLength={160}
              aria-invalid={errors.name ? 'true' : undefined}
              data-autofocus
            />
          </Field>

          <Field label={t('Razão social')} htmlFor="studio-legal-name" error={errors.legalName}>
            <input
              id="studio-legal-name"
              type="text"
              value={form.legalName}
              onChange={(event) => updateField('legalName', event.target.value)}
              maxLength={200}
              placeholder={t('Ex.: Nome Empresarial Ltda.')}
              aria-invalid={errors.legalName ? 'true' : undefined}
            />
          </Field>

          <Field label={t('CNPJ / CPF')} htmlFor="studio-document" error={errors.document}>
            <input
              id="studio-document"
              type="text"
              value={form.document}
              onChange={(event) => updateField('document', event.target.value)}
              maxLength={40}
              aria-invalid={errors.document ? 'true' : undefined}
            />
          </Field>
        </div>

        <p className="dialog-section-label">{t('Contato e endereço')}</p>
        <div className="form-grid cols-2">
          <Field label={t('E-mail')} htmlFor="studio-email" error={errors.email}>
            <input
              id="studio-email"
              type="email"
              value={form.email}
              onChange={(event) => updateField('email', event.target.value)}
              maxLength={160}
              placeholder={t('contato@estudio.com.br')}
              aria-invalid={errors.email ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Telefone')} htmlFor="studio-phone" error={errors.phone}>
            <input
              id="studio-phone"
              type="text"
              value={form.phone}
              onChange={(event) => updateField('phone', event.target.value)}
              maxLength={60}
              placeholder="+55 11 90000-0000"
              aria-invalid={errors.phone ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Site')} htmlFor="studio-website" error={errors.website}>
            <input
              id="studio-website"
              type="text"
              value={form.website}
              onChange={(event) => updateField('website', event.target.value)}
              maxLength={200}
              placeholder={t('estudio.com.br')}
              aria-invalid={errors.website ? 'true' : undefined}
            />
          </Field>

          <Field label={t('Cidade')} htmlFor="studio-city" error={errors.city}>
            <input
              id="studio-city"
              type="text"
              value={form.city}
              onChange={(event) => updateField('city', event.target.value)}
              maxLength={120}
              placeholder={t('Cidade, UF')}
              aria-invalid={errors.city ? 'true' : undefined}
            />
          </Field>

          <Field
            label={t('Endereço')}
            htmlFor="studio-address"
            error={errors.address}
            className="span-2"
          >
            <input
              id="studio-address"
              type="text"
              value={form.address}
              onChange={(event) => updateField('address', event.target.value)}
              placeholder={t('Rua, número, complemento e bairro')}
              aria-invalid={errors.address ? 'true' : undefined}
            />
          </Field>
        </div>

        <p className="dialog-section-label">{t('Padrões de orçamento')}</p>
        <div className="form-grid cols-2">
          <Field
            label={t('Validade padrão (dias)')}
            htmlFor="studio-validity"
            error={errors.defaultValidityDays}
            hint={t('Usada como sugestão de validade em novos orçamentos.')}
          >
            <input
              id="studio-validity"
              type="number"
              min="1"
              max="365"
              step="1"
              value={form.defaultValidityDays}
              onChange={(event) => updateField('defaultValidityDays', event.target.value)}
              aria-invalid={errors.defaultValidityDays ? 'true' : undefined}
            />
          </Field>

          <Field
            label={t('Nota do rodapé')}
            htmlFor="studio-footer"
            error={errors.footerNote}
            hint={t('Aparece no rodapé do PDF.')}
          >
            <input
              id="studio-footer"
              type="text"
              value={form.footerNote}
              onChange={(event) => updateField('footerNote', event.target.value)}
              placeholder={t('Ex.: Orçamento confidencial.')}
              aria-invalid={errors.footerNote ? 'true' : undefined}
            />
          </Field>

          <Field
            label={t('Condições gerais padrão')}
            htmlFor="studio-conditions"
            error={errors.defaultConditions}
            className="span-2"
            hint={t('Sugeridas automaticamente em novos orçamentos e editáveis antes de salvar.')}
          >
            <textarea
              id="studio-conditions"
              rows={4}
              value={form.defaultConditions}
              onChange={(event) => updateField('defaultConditions', event.target.value)}
              aria-invalid={errors.defaultConditions ? 'true' : undefined}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
