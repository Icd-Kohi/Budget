import { t } from './i18n.js';
import { parseDecimal, roundMoney, roundQuantity, scaled, todayISO, addDaysISO } from './format.js';

export function duplicateDraft(source, studio) {
  const { id, code, version, items, ...data } = source;
  const issueDate = todayISO();
  return {
    ...data,
    status: 'RASCUNHO',
    issueDate,
    validUntil: addDaysISO(issueDate, studio.defaultValidityDays),
    items: items.map(({ id, quoteId, ...item }) => item),
  };
}
const line = (qty, price) => Number((scaled(qty, 3) * scaled(price) + 500n) / 1000n) / 100;

export function prepareQuotePreview(form, { initialQuote, studio }) {
  const items = form.items.map((item) => {
    const rawQuantity = parseDecimal(item.quantity);
    const rawPrice = parseDecimal(item.unitPrice);
    const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? roundQuantity(rawQuantity) : 0;
    const unitPrice = Number.isFinite(rawPrice) && rawPrice >= 0 ? roundMoney(rawPrice) : 0;
    return {
      key: item.key,
      serviceId: item.serviceId ?? null,
      title: item.title ?? '',
      description: item.description ?? '',
      unit: item.unit ?? '',
      quantity,
      unitPrice,
      lineTotal: line(quantity, unitPrice),
    };
  });

  const subtotal = roundMoney(items.reduce((sum, item) => roundMoney(sum + item.lineTotal), 0));

  const rawDiscount = parseDecimal(form.discountValue);
  const discountValue = Number.isFinite(rawDiscount) && rawDiscount > 0 ? roundMoney(rawDiscount) : 0;

  let discountAmount = 0;
  if (form.discountType === 'PERCENT') {
    discountAmount =
      Number((scaled(subtotal) * scaled(Math.min(discountValue, 100)) + 5000n) / 10000n) / 100;
  } else if (form.discountType === 'FIXED') {
    discountAmount = roundMoney(Math.min(discountValue, subtotal));
  }

  const total = roundMoney(Math.max(0, subtotal - discountAmount));

  const issuer = initialQuote
    ? {
        issuerName: initialQuote.issuerName,
        issuerLegalName: initialQuote.issuerLegalName,
        issuerDocument: initialQuote.issuerDocument,
        issuerEmail: initialQuote.issuerEmail,
        issuerPhone: initialQuote.issuerPhone,
        issuerWebsite: initialQuote.issuerWebsite,
        issuerAddress: initialQuote.issuerAddress,
        issuerCity: initialQuote.issuerCity,
      }
    : {
        issuerName: studio?.name ?? '',
        issuerLegalName: studio?.legalName ?? '',
        issuerDocument: studio?.document ?? '',
        issuerEmail: studio?.email ?? '',
        issuerPhone: studio?.phone ?? '',
        issuerWebsite: studio?.website ?? '',
        issuerAddress: studio?.address ?? '',
        issuerCity: studio?.city ?? '',
      };

  return {
    code: initialQuote?.code ?? t('Novo orçamento'),
    title: form.title.trim() || t('Título do orçamento'),
    status: form.status,
    issueDate: form.issueDate,
    validUntil: form.validUntil,
    ...issuer,
    clientName: form.clientName,
    clientContactName: form.clientContactName,
    clientDocument: form.clientDocument,
    clientEmail: form.clientEmail,
    clientPhone: form.clientPhone,
    clientCity: form.clientCity,
    clientAddress: form.clientAddress,
    subtotal,
    discountType: form.discountType,
    discountValue,
    discountAmount,
    total,
    paymentTerms: form.paymentTerms,
    conditions: form.conditions,
    notes: form.notes,
    items,
  };
}

export function validateQuoteForm(form) {
  const errors = {};
  const subtitle = String(form.title ?? '').trim();

  if (!subtitle) {
    errors.title = 'Informe o título do orçamento.';
  } else if (subtitle.length > 200) {
    errors.title = 'O título deve ter no máximo 200 caracteres.';
  }

  if (!form.issueDate) {
    errors.issueDate = 'Informe a data de emissão.';
  }
  if (!form.validUntil) {
    errors.validUntil = 'Informe a validade.';
  } else if (form.issueDate && form.validUntil < form.issueDate) {
    errors.validUntil = 'A validade não pode ser anterior à emissão.';
  }

  if (!String(form.clientName ?? '').trim()) {
    errors.clientName = 'Informe o nome do cliente.';
  } else if (String(form.clientName).trim().length > 180) {
    errors.clientName = 'O nome do cliente deve ter no máximo 180 caracteres.';
  }

  const email = String(form.clientEmail ?? '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.clientEmail = 'Informe um e-mail válido.';
  }

  if (!form.items.length) {
    errors.items = 'Adicione pelo menos um item ao orçamento.';
  }

  let subtotal = 0;
  form.items.forEach((item) => {
    const prefix = `item-${item.key}`;
    const title = String(item.title ?? '').trim();
    const unit = String(item.unit ?? '').trim();
    const quantity = parseDecimal(item.quantity);
    const unitPrice = parseDecimal(item.unitPrice);
    subtotal = roundMoney(subtotal + line(quantity, unitPrice));

    if (!title) {
      errors[`${prefix}-title`] = 'Informe o título do item.';
    } else if (title.length > 200) {
      errors[`${prefix}-title`] = 'O título deve ter no máximo 200 caracteres.';
    }
    if (!unit) {
      errors[`${prefix}-unit`] = 'Informe a unidade.';
    } else if (unit.length > 40) {
      errors[`${prefix}-unit`] = 'A unidade deve ter no máximo 40 caracteres.';
    }
    if (!Number.isFinite(quantity) || quantity < 0.001 || roundQuantity(quantity) >= 1e9) {
      errors[`${prefix}-quantity`] = 'Informe uma quantidade entre 0,001 e 999.999.999,999.';
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      errors[`${prefix}-unitPrice`] = 'Informe um valor igual ou maior que zero.';
    } else if (roundMoney(unitPrice) >= 1e10 || line(quantity, unitPrice) >= 1e10) {
      errors[`${prefix}-unitPrice`] = 'Valor acima do limite de R$ 9.999.999.999,99.';
    }
  });

  if (subtotal >= 1e10) errors.items = 'O subtotal não pode ultrapassar R$ 9.999.999.999,99.';
  const rawDiscount = parseDecimal(form.discountValue);
  if (form.discountType !== 'NONE') {
    if (!Number.isFinite(rawDiscount) || rawDiscount < 0) {
      errors.discountValue = 'Informe um desconto válido.';
    } else if (form.discountType === 'PERCENT' && roundMoney(rawDiscount) > 100) {
      errors.discountValue = 'O desconto percentual não pode passar de 100%.';
    } else if (form.discountType === 'FIXED') {
      if (roundMoney(rawDiscount) > subtotal) {
        errors.discountValue = 'O desconto fixo não pode ser maior que o subtotal.';
      }
    }
  }

  return errors;
}
