import { createDefaultStudio, requestResult, STORE, transact } from './lib/db.js';
import { scaled } from './lib/format.js';

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'ERROR', fields = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

const STATUS_VALUES = new Set(['RASCUNHO', 'ENVIADA', 'APROVADA', 'RECUSADA', 'EXPIRADA']);
const DISCOUNT_TYPES = new Set(['NONE', 'PERCENT', 'FIXED']);
const MAX_QUANTITY_MILLI = 999_999_999_999n; // 999,999,999.999
const MAX_MONEY_CENTS = 1_000_000_000_000n; // R$ 9,999,999,999.99

const notFound = (message, code = 'NOT_FOUND') =>
  new ApiError(message, { status: 404, code });

const badRequest = (message) => new ApiError(message, { status: 400, code: 'BAD_REQUEST' });

const validationError = (fields) =>
  new ApiError('Verifique os campos destacados.', {
    status: 400,
    code: 'VALIDATION_ERROR',
    fields,
  });

const invalidPayload = () => badRequest('Dados inválidos na requisição.');

function clean(value) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed === '' ? null : trimmed;
}

function firstNonBlank(primary, fallback) {
  return clean(primary) ?? clean(fallback);
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
}

function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  if (year < 1) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function nowISO() {
  return new Date().toISOString();
}

function validateMax(errors, field, value, max, message) {
  if (value !== null && value !== undefined && String(value).length > max) {
    errors[field] = message;
  }
}

function storage(operation) {
  return Promise.resolve()
    .then(operation)
    .catch((error) => {
      if (error instanceof ApiError) throw error;
      throw new ApiError('Não foi possível concluir a operação no armazenamento local.', {
        status: 0,
        code: 'STORAGE_ERROR',
      });
    });
}

function moneyNumber(cents) {
  return Number(cents) / 100;
}

function compareText(a, b) {
  const left = String(a ?? '').toLowerCase();
  const right = String(b ?? '').toLowerCase();
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function normalizeId(id) {
  const value = Number(id);
  return Number.isInteger(value) && value > 0 ? value : null;
}

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

function validateStudio(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalidPayload();
  const errors = {};
  const name = clean(payload.name);
  const legalName = clean(payload.legalName);
  const document = clean(payload.document);
  const email = clean(payload.email);
  const phone = clean(payload.phone);
  const website = clean(payload.website);
  const city = clean(payload.city);

  if (!name) errors.name = 'O nome do estúdio é obrigatório.';
  validateMax(errors, 'name', name, 160, 'O nome deve ter no máximo 160 caracteres.');
  validateMax(
    errors,
    'legalName',
    legalName,
    200,
    'A razão social deve ter no máximo 200 caracteres.',
  );
  validateMax(errors, 'document', document, 40, 'O CNPJ/CPF deve ter no máximo 40 caracteres.');
  if (email && !isEmail(email)) errors.email = 'Informe um e-mail válido.';
  validateMax(errors, 'email', email, 160, 'O e-mail deve ter no máximo 160 caracteres.');
  validateMax(errors, 'phone', phone, 60, 'O telefone deve ter no máximo 60 caracteres.');
  validateMax(errors, 'website', website, 200, 'O site deve ter no máximo 200 caracteres.');
  validateMax(errors, 'city', city, 120, 'A cidade deve ter no máximo 120 caracteres.');

  const rawValidity = payload.defaultValidityDays;
  if (rawValidity === null || rawValidity === undefined || rawValidity === '') {
    errors.defaultValidityDays = 'A validade padrão é obrigatória.';
  } else {
    const validity = Number(rawValidity);
    if (!Number.isInteger(validity)) {
      errors.defaultValidityDays = 'Use um número inteiro de pelo menos 1 dia.';
    } else if (validity < 1) {
      errors.defaultValidityDays = 'A validade padrão deve ser de pelo menos 1 dia.';
    } else if (validity > 365) {
      errors.defaultValidityDays = 'A validade padrão não pode ultrapassar 365 dias.';
    }
  }

  if (Object.keys(errors).length > 0) throw validationError(errors);
}

function normalizeLogoUpdate(value) {
  // Omitted or null keeps the existing logo; an empty string removes it.
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    throw validationError({ logoPng: 'Logotipo inválido. Escolha outra imagem.' });
  }
  const raw = value.trim();
  if (raw === '') return null;
  if (raw.length > 1_400_000) {
    throw validationError({ logoPng: 'O logotipo processado é muito grande.' });
  }
  if (raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) {
    throw validationError({ logoPng: 'Logotipo inválido. Escolha outra imagem.' });
  }

  let bytes;
  try {
    const binary = atob(raw);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  } catch {
    throw validationError({ logoPng: 'Logotipo inválido. Escolha outra imagem.' });
  }

  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const isPng =
    bytes.length >= 24 && pngSignature.every((byte, index) => bytes[index] === byte);
  if (!isPng) {
    throw validationError({ logoPng: 'Logotipo inválido. Escolha outra imagem.' });
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (!width || !height || width > 600 || height > 400) {
    throw validationError({ logoPng: 'Logotipo inválido. Escolha outra imagem.' });
  }
  return raw;
}

async function getStudio() {
  return transact([STORE.studio], 'readonly', async (tx) => {
    const studio = await requestResult(tx.objectStore(STORE.studio).get(1));
    return studio || createDefaultStudio();
  });
}

async function updateStudio(payload) {
  validateStudio(payload);
  const logoUpdate = normalizeLogoUpdate(payload.logoPng);

  return transact([STORE.studio], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.studio);
    const existing = (await requestResult(store.get(1))) || createDefaultStudio();
    const record = {
      id: 1,
      name: clean(payload.name),
      legalName: clean(payload.legalName),
      document: clean(payload.document),
      email: clean(payload.email),
      phone: clean(payload.phone),
      website: clean(payload.website),
      address: clean(payload.address),
      city: clean(payload.city),
      defaultValidityDays: Number(payload.defaultValidityDays),
      defaultConditions: clean(payload.defaultConditions),
      footerNote: clean(payload.footerNote),
      logoPng: logoUpdate === undefined ? existing.logoPng ?? null : logoUpdate,
      updatedAt: nowISO(),
    };
    await requestResult(store.put(record));
    return record;
  });
}

// ---------------------------------------------------------------------------
// Clients
// ---------------------------------------------------------------------------

function validateClient(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalidPayload();
  const errors = {};
  const name = clean(payload.name);
  const contactName = clean(payload.contactName);
  const document = clean(payload.document);
  const email = clean(payload.email);
  const phone = clean(payload.phone);
  const city = clean(payload.city);

  if (!name) errors.name = 'O nome do cliente é obrigatório.';
  validateMax(errors, 'name', name, 180, 'O nome deve ter no máximo 180 caracteres.');
  validateMax(errors, 'contactName', contactName, 160, 'O contato deve ter no máximo 160 caracteres.');
  validateMax(errors, 'document', document, 40, 'O CNPJ/CPF deve ter no máximo 40 caracteres.');
  if (email && !isEmail(email)) errors.email = 'Informe um e-mail válido.';
  validateMax(errors, 'email', email, 160, 'O e-mail deve ter no máximo 160 caracteres.');
  validateMax(errors, 'phone', phone, 60, 'O telefone deve ter no máximo 60 caracteres.');
  validateMax(errors, 'city', city, 120, 'A cidade deve ter no máximo 120 caracteres.');

  if (Object.keys(errors).length > 0) throw validationError(errors);
}

function clientRecord(payload, existing = null) {
  const timestamp = nowISO();
  return {
    ...(existing ? { id: existing.id, createdAt: existing.createdAt } : {}),
    name: clean(payload.name),
    contactName: clean(payload.contactName),
    document: clean(payload.document),
    email: clean(payload.email),
    phone: clean(payload.phone),
    city: clean(payload.city),
    address: clean(payload.address),
    notes: clean(payload.notes),
    ...(existing ? {} : { createdAt: timestamp }),
    updatedAt: timestamp,
  };
}

async function listClients(search = '') {
  const needle = clean(search)?.toLowerCase() || '';
  return transact([STORE.clients], 'readonly', async (tx) => {
    const clients = await requestResult(tx.objectStore(STORE.clients).getAll());
    return clients
      .filter((client) => {
        if (!needle) return true;
        return [client.name, client.contactName, client.email, client.city].some((value) =>
          String(value ?? '')
            .toLowerCase()
            .includes(needle),
        );
      })
      .sort(
        (a, b) =>
          compareText(a.name, b.name) ||
          Number(a.id) - Number(b.id),
      );
  });
}

async function createClient(payload) {
  validateClient(payload);
  return transact([STORE.clients], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.clients);
    const record = clientRecord(payload);
    const id = await requestResult(store.add(record));
    return { ...record, id };
  });
}

async function updateClient(id, payload) {
  validateClient(payload);
  const clientId = normalizeId(id);
  return transact([STORE.clients], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.clients);
    const existing = clientId ? await requestResult(store.get(clientId)) : null;
    if (!existing) throw notFound('Cliente não encontrado.');
    const record = clientRecord(payload, existing);
    await requestResult(store.put(record));
    return record;
  });
}

async function deleteClient(id) {
  const clientId = normalizeId(id);
  return transact([STORE.clients, STORE.quotes], 'readwrite', async (tx) => {
    const clientStore = tx.objectStore(STORE.clients);
    const existing = clientId ? await requestResult(clientStore.get(clientId)) : null;
    if (!existing) throw notFound('Cliente não encontrado.');
    await requestResult(clientStore.delete(clientId));

    // Same as ON DELETE SET NULL: the quote keeps its client snapshot.
    const quoteStore = tx.objectStore(STORE.quotes);
    const quotes = await requestResult(quoteStore.getAll());
    for (const quote of quotes) {
      if (quote.clientId === clientId) {
        await requestResult(quoteStore.put({ ...quote, clientId: null }));
      }
    }
    return null;
  });
}

// ---------------------------------------------------------------------------
// Services
// ---------------------------------------------------------------------------

function validateService(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalidPayload();
  const errors = {};
  const name = clean(payload.name);
  const category = clean(payload.category);
  const unit = clean(payload.unit);

  if (!name) errors.name = 'O nome do serviço é obrigatório.';
  validateMax(errors, 'name', name, 180, 'O nome deve ter no máximo 180 caracteres.');
  if (!category) errors.category = 'A categoria é obrigatória.';
  validateMax(errors, 'category', category, 100, 'A categoria deve ter no máximo 100 caracteres.');
  if (!unit) errors.unit = 'A unidade é obrigatória.';
  validateMax(errors, 'unit', unit, 40, 'A unidade deve ter no máximo 40 caracteres.');

  const rawPrice = payload.defaultPrice;
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') {
    errors.defaultPrice = 'O valor padrão é obrigatório.';
  } else {
    const price = Number(rawPrice);
    if (!Number.isFinite(price)) {
      errors.defaultPrice = 'Dados inválidos na requisição.';
    } else if (price < 0) {
      errors.defaultPrice = 'O valor padrão não pode ser negativo.';
    } else if (scaled(price, 2) >= MAX_MONEY_CENTS) {
      errors.defaultPrice = 'Valor acima do limite de R$ 9.999.999.999,99.';
    }
  }

  if (Object.keys(errors).length > 0) throw validationError(errors);
}

function serviceRecord(payload, existing = null) {
  const timestamp = nowISO();
  const roundedPrice = moneyNumber(scaled(Number(payload.defaultPrice), 2));
  return {
    ...(existing ? { id: existing.id, createdAt: existing.createdAt } : {}),
    name: clean(payload.name),
    category: clean(payload.category),
    description: clean(payload.description),
    unit: clean(payload.unit),
    defaultPrice: roundedPrice,
    active: Boolean(payload.active),
    ...(existing ? {} : { createdAt: timestamp }),
    updatedAt: timestamp,
  };
}

async function listServices({ search, activeOnly } = {}) {
  const needle = clean(search)?.toLowerCase() || '';
  return transact([STORE.services], 'readonly', async (tx) => {
    const services = await requestResult(tx.objectStore(STORE.services).getAll());
    return services
      .filter((service) => {
        if (activeOnly && !service.active) return false;
        if (!needle) return true;
        return [service.name, service.category, service.description].some((value) =>
          String(value ?? '')
            .toLowerCase()
            .includes(needle),
        );
      })
      .sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return (
          compareText(a.category, b.category) ||
          compareText(a.name, b.name) ||
          Number(a.id) - Number(b.id)
        );
      });
  });
}

async function createService(payload) {
  validateService(payload);
  return transact([STORE.services], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.services);
    const record = serviceRecord(payload);
    const id = await requestResult(store.add(record));
    return { ...record, id };
  });
}

async function updateService(id, payload) {
  validateService(payload);
  const serviceId = normalizeId(id);
  return transact([STORE.services], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.services);
    const existing = serviceId ? await requestResult(store.get(serviceId)) : null;
    if (!existing) throw notFound('Serviço não encontrado.');
    const record = serviceRecord(payload, existing);
    await requestResult(store.put(record));
    return record;
  });
}

async function deleteService(id) {
  const serviceId = normalizeId(id);
  return transact([STORE.services, STORE.quotes], 'readwrite', async (tx) => {
    const serviceStore = tx.objectStore(STORE.services);
    const existing = serviceId ? await requestResult(serviceStore.get(serviceId)) : null;
    if (!existing) throw notFound('Serviço não encontrado.');
    await requestResult(serviceStore.delete(serviceId));

    // Same as ON DELETE SET NULL: line items keep their saved title and price.
    const quoteStore = tx.objectStore(STORE.quotes);
    const quotes = await requestResult(quoteStore.getAll());
    for (const quote of quotes) {
      let changed = false;
      const items = (quote.items || []).map((item) => {
        if (item.serviceId === serviceId) {
          changed = true;
          return { ...item, serviceId: null };
        }
        return item;
      });
      if (changed) {
        await requestResult(quoteStore.put({ ...quote, items }));
      }
    }
    return null;
  });
}

// ---------------------------------------------------------------------------
// Quotes
// ---------------------------------------------------------------------------

function validateQuote(payload, updating) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw invalidPayload();
  const errors = {};
  const title = clean(payload.title);
  const clientContactName = clean(payload.clientContactName);
  const clientDocument = clean(payload.clientDocument);
  const clientEmail = clean(payload.clientEmail);
  const clientPhone = clean(payload.clientPhone);
  const clientCity = clean(payload.clientCity);

  if (!title) errors.title = 'O título do orçamento é obrigatório.';
  validateMax(errors, 'title', title, 200, 'O título deve ter no máximo 200 caracteres.');

  if (!payload.status) {
    errors.status = 'O status é obrigatório.';
  } else if (!STATUS_VALUES.has(payload.status)) {
    errors.status = 'Dados inválidos na requisição.';
  }

  if (!payload.issueDate) {
    errors.issueDate = 'A data de emissão é obrigatória.';
  } else if (!isISODate(payload.issueDate)) {
    errors.issueDate = 'Dados inválidos na requisição.';
  }
  if (!payload.validUntil) {
    errors.validUntil = 'A validade é obrigatória.';
  } else if (!isISODate(payload.validUntil)) {
    errors.validUntil = 'Dados inválidos na requisição.';
  }

  validateMax(
    errors,
    'clientName',
    clean(payload.clientName),
    180,
    'O nome do cliente deve ter no máximo 180 caracteres.',
  );
  validateMax(
    errors,
    'clientContactName',
    clientContactName,
    160,
    'O contato deve ter no máximo 160 caracteres.',
  );
  validateMax(
    errors,
    'clientDocument',
    clientDocument,
    40,
    'O CNPJ/CPF deve ter no máximo 40 caracteres.',
  );
  if (clientEmail && !isEmail(clientEmail)) {
    errors.clientEmail = 'Informe um e-mail válido para o cliente.';
  }
  validateMax(
    errors,
    'clientEmail',
    clientEmail,
    160,
    'O e-mail deve ter no máximo 160 caracteres.',
  );
  validateMax(
    errors,
    'clientPhone',
    clientPhone,
    60,
    'O telefone deve ter no máximo 60 caracteres.',
  );
  validateMax(
    errors,
    'clientCity',
    clientCity,
    120,
    'A cidade deve ter no máximo 120 caracteres.',
  );

  const discountType = payload.discountType ?? 'NONE';
  if (!DISCOUNT_TYPES.has(discountType)) {
    errors.discountType = 'Dados inválidos na requisição.';
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    errors.items = 'Adicione pelo menos um item ao orçamento.';
  } else {
    payload.items.forEach((item, index) => {
      const prefix = `items[${index}].`;
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        errors[`${prefix}title`] = 'O título do item é obrigatório.';
        return;
      }
      const itemTitle = clean(item.title);
      const unit = clean(item.unit);
      if (!itemTitle) {
        errors[`${prefix}title`] = 'Informe o título do item.';
      }
      validateMax(
        errors,
        `${prefix}title`,
        itemTitle,
        200,
        'O título do item deve ter no máximo 200 caracteres.',
      );
      if (!unit) {
        errors[`${prefix}unit`] = 'Informe a unidade do item.';
      }
      validateMax(
        errors,
        `${prefix}unit`,
        unit,
        40,
        'A unidade deve ter no máximo 40 caracteres.',
      );
      if (item.quantity === null || item.quantity === undefined || item.quantity === '') {
        errors[`${prefix}quantity`] = 'Informe a quantidade.';
      } else {
        const quantity = Number(item.quantity);
        if (!Number.isFinite(quantity) || quantity < 0.001) {
          errors[`${prefix}quantity`] = 'A quantidade deve ser maior que zero.';
        } else if (scaled(quantity, 3) > MAX_QUANTITY_MILLI) {
          errors[`${prefix}quantity`] = 'Informe uma quantidade entre 0,001 e 999.999.999,999.';
        }
      }
      if (item.unitPrice === null || item.unitPrice === undefined || item.unitPrice === '') {
        errors[`${prefix}unitPrice`] = 'Informe o valor unitário.';
      } else {
        const unitPrice = Number(item.unitPrice);
        if (!Number.isFinite(unitPrice)) {
          errors[`${prefix}unitPrice`] = 'Dados inválidos na requisição.';
        } else if (unitPrice < 0) {
          errors[`${prefix}unitPrice`] = 'O valor unitário não pode ser negativo.';
        }
      }
    });
  }

  if (Object.keys(errors).length > 0) throw validationError(errors);

  if (payload.validUntil < payload.issueDate) {
    throw badRequest('A data de validade não pode ser anterior à data de emissão.');
  }

  if (updating) {
    const version = payload.version;
    if (version === null || version === undefined || version === '') {
      throw badRequest('A versão do orçamento é obrigatória para atualização.');
    }
    if (!Number.isInteger(Number(version)) || Number(version) < 0) {
      throw badRequest('Dados inválidos na requisição.');
    }
  }
}

function resolveClientSnapshot(payload, catalogClient) {
  const suppliedName = clean(payload.clientName);
  const name = suppliedName ?? clean(catalogClient?.name);
  if (!name) throw badRequest('Informe ou selecione o cliente do orçamento.');
  const clientId = catalogClient?.id ?? null;

  if (suppliedName !== null) {
    // A typed snapshot may deliberately have blank contact fields.
    return {
      clientId,
      clientName: name,
      clientContactName: clean(payload.clientContactName),
      clientDocument: clean(payload.clientDocument),
      clientEmail: clean(payload.clientEmail),
      clientPhone: clean(payload.clientPhone),
      clientCity: clean(payload.clientCity),
      clientAddress: clean(payload.clientAddress),
    };
  }

  return {
    clientId,
    clientName: name,
    clientContactName: firstNonBlank(payload.clientContactName, catalogClient?.contactName),
    clientDocument: firstNonBlank(payload.clientDocument, catalogClient?.document),
    clientEmail: firstNonBlank(payload.clientEmail, catalogClient?.email),
    clientPhone: firstNonBlank(payload.clientPhone, catalogClient?.phone),
    clientCity: firstNonBlank(payload.clientCity, catalogClient?.city),
    clientAddress: firstNonBlank(payload.clientAddress, catalogClient?.address),
  };
}

function buildLineItems(requestedItems, serviceIds) {
  return requestedItems.map((item, index) => {
    const quantityMilli = scaled(Number(item.quantity), 3);
    const unitPriceCents = scaled(Number(item.unitPrice), 2);
    if (quantityMilli <= 0n) throw badRequest('A quantidade deve ser maior que zero.');
    if (quantityMilli > MAX_QUANTITY_MILLI) {
      throw badRequest('Informe uma quantidade entre 0,001 e 999.999.999,999.');
    }
    if (unitPriceCents < 0n) throw badRequest('O valor unitário não pode ser negativo.');
    const lineCents = (quantityMilli * unitPriceCents + 500n) / 1000n;
    if (lineCents >= MAX_MONEY_CENTS) {
      throw badRequest('Valor acima do limite de R$ 9.999.999.999,99.');
    }

    let serviceId = item.serviceId ?? null;
    if (serviceId !== null) {
      serviceId = Number(serviceId);
      if (!Number.isFinite(serviceId) || !serviceIds.has(serviceId)) serviceId = null;
    }

    return {
      serviceId,
      sortOrder: index,
      title: clean(item.title),
      description: clean(item.description),
      unit: clean(item.unit),
      quantity: Number(quantityMilli) / 1000,
      unitPrice: moneyNumber(unitPriceCents),
      lineTotal: moneyNumber(lineCents),
      lineCents,
    };
  });
}

function calculateTotals(items, payload) {
  const subtotalCents = items.reduce((sum, item) => sum + item.lineCents, 0n);
  if (subtotalCents >= MAX_MONEY_CENTS) {
    throw badRequest('O subtotal não pode ultrapassar R$ 9.999.999.999,99.');
  }

  const discountType = payload.discountType ?? 'NONE';
  const rawDiscount = payload.discountValue ?? 0;
  const parsedDiscount = Number(rawDiscount);
  if (!Number.isFinite(parsedDiscount)) throw invalidPayload();
  const inputCents = scaled(parsedDiscount, 2);
  if (inputCents < 0n) throw badRequest('O desconto não pode ser negativo.');

  let discountValueCents = 0n;
  let discountAmountCents = 0n;
  if (discountType === 'PERCENT') {
    if (inputCents > 10_000n) {
      throw badRequest('O desconto percentual não pode ultrapassar 100%.');
    }
    discountValueCents = inputCents;
    discountAmountCents = (subtotalCents * discountValueCents + 5000n) / 10000n;
  } else if (discountType === 'FIXED') {
    if (inputCents > subtotalCents) {
      throw badRequest('O desconto fixo não pode ser maior que o subtotal.');
    }
    discountValueCents = inputCents;
    discountAmountCents = inputCents;
  }

  return {
    subtotal: moneyNumber(subtotalCents),
    discountType,
    discountValue: moneyNumber(discountValueCents),
    discountAmount: moneyNumber(discountAmountCents),
    total: moneyNumber(subtotalCents - discountAmountCents),
  };
}

function publicItems(items, startId) {
  let id = startId;
  return items.map(({ lineCents, ...item }) => {
    void lineCents;
    return { id: id++, ...item };
  });
}

function nextItemId(quotes) {
  let max = 0;
  for (const quote of quotes) {
    for (const item of quote.items || []) {
      const id = Number(item.id);
      if (Number.isInteger(id) && id > max) max = id;
    }
  }
  return max + 1;
}

function nextQuoteCode(quotes, issueDate) {
  const year = issueDate.slice(0, 4);
  const prefix = `ORC-${year}-`;
  let max = 0;
  for (const quote of quotes) {
    if (typeof quote.code !== 'string' || !quote.code.startsWith(prefix)) continue;
    const suffix = quote.code.slice(prefix.length);
    if (/^\d+$/.test(suffix)) max = Math.max(max, Number(suffix));
  }
  return `${prefix}${String(max + 1).padStart(3, '0')}`;
}

function issuerSnapshot(studio) {
  const profile = studio || createDefaultStudio();
  return {
    issuerName: profile.name ?? '',
    issuerLegalName: profile.legalName ?? null,
    issuerDocument: profile.document ?? null,
    issuerEmail: profile.email ?? null,
    issuerPhone: profile.phone ?? null,
    issuerWebsite: profile.website ?? null,
    issuerAddress: profile.address ?? null,
    issuerCity: profile.city ?? null,
  };
}

function compareQuotes(a, b) {
  if (a.issueDate !== b.issueDate) return a.issueDate < b.issueDate ? 1 : -1;
  return Number(b.id) - Number(a.id);
}

function summaryFromQuote(quote) {
  return {
    id: quote.id,
    code: quote.code,
    title: quote.title,
    status: quote.status,
    issueDate: quote.issueDate,
    validUntil: quote.validUntil,
    clientId: quote.clientId ?? null,
    clientName: quote.clientName,
    total: quote.total,
    itemCount: quote.items?.length ?? 0,
    version: quote.version,
    updatedAt: quote.updatedAt,
  };
}

function normalizeStatusFilter(status) {
  if (status === undefined || status === null || status === '') return null;
  if (!STATUS_VALUES.has(status)) throw badRequest('Dados inválidos na requisição.');
  return status;
}

function filterQuotes(quotes, search, status) {
  const forcedStatus = normalizeStatusFilter(status);
  const needle = clean(search)?.toLowerCase() || '';
  return quotes
    .filter((quote) => {
      if (forcedStatus && quote.status !== forcedStatus) return false;
      if (!needle) return true;
      return [quote.code, quote.title, quote.clientName].some((value) =>
        String(value ?? '')
          .toLowerCase()
          .includes(needle),
      );
    })
    .sort(compareQuotes);
}

async function listQuotes({ search, status } = {}) {
  return transact([STORE.quotes], 'readonly', async (tx) => {
    const quotes = await requestResult(tx.objectStore(STORE.quotes).getAll());
    return filterQuotes(quotes, search, status).map(summaryFromQuote);
  });
}

async function quotePage({ search, status, page = 1, size = 12, focusId } = {}) {
  const requestedPage = Number(page);
  const requestedSize = Number(size);
  if (
    !Number.isInteger(requestedPage) ||
    !Number.isInteger(requestedSize) ||
    requestedPage < 1 ||
    requestedSize < 1 ||
    requestedSize > 100
  ) {
    throw badRequest('Informe uma página positiva e entre 1 e 100 registros.');
  }

  return transact([STORE.quotes], 'readonly', async (tx) => {
    const quotes = await requestResult(tx.objectStore(STORE.quotes).getAll());
    const filtered = filterQuotes(quotes, search, status);
    const total = filtered.length;
    let currentPage = requestedPage;

    if (focusId !== undefined && focusId !== null && focusId !== '') {
      const wanted = Number(focusId);
      const position = filtered.findIndex((quote) => quote.id === wanted);
      if (position >= 0) currentPage = Math.floor(position / requestedSize) + 1;
    }

    const pageCount = Math.max(1, Math.ceil(total / requestedSize));
    currentPage = Math.min(currentPage, pageCount);
    const offset = (currentPage - 1) * requestedSize;
    return {
      items: filtered.slice(offset, offset + requestedSize).map(summaryFromQuote),
      total,
      page: currentPage,
      size: requestedSize,
    };
  });
}

async function getQuote(id) {
  const quoteId = normalizeId(id);
  return transact([STORE.quotes], 'readonly', async (tx) => {
    const quote = quoteId ? await requestResult(tx.objectStore(STORE.quotes).get(quoteId)) : null;
    if (!quote) throw notFound('Orçamento não encontrado.');
    return quote;
  });
}

async function createQuote(payload) {
  validateQuote(payload, false);
  return transact(
    [STORE.studio, STORE.clients, STORE.services, STORE.quotes],
    'readwrite',
    async (tx) => {
      const studioStore = tx.objectStore(STORE.studio);
      const clientStore = tx.objectStore(STORE.clients);
      const serviceStore = tx.objectStore(STORE.services);
      const quoteStore = tx.objectStore(STORE.quotes);

      const [studioRecord, services, quotes] = await Promise.all([
        requestResult(studioStore.get(1)),
        requestResult(serviceStore.getAll()),
        requestResult(quoteStore.getAll()),
      ]);
      const studio = studioRecord || createDefaultStudio();
      const catalogClientId = normalizeId(payload.clientId);
      const catalogClient = catalogClientId
        ? await requestResult(clientStore.get(catalogClientId))
        : null;

      const client = resolveClientSnapshot(payload, catalogClient);
      const serviceIds = new Set(services.map((service) => service.id));
      const lineItems = buildLineItems(payload.items, serviceIds);
      const totals = calculateTotals(lineItems, payload);

      const now = nowISO();
      const record = {
        code: nextQuoteCode(quotes, payload.issueDate),
        title: clean(payload.title),
        status: payload.status,
        issueDate: payload.issueDate,
        validUntil: payload.validUntil,
        clientId: client.clientId,
        ...issuerSnapshot(studio),
        clientName: client.clientName,
        clientContactName: client.clientContactName,
        clientDocument: client.clientDocument,
        clientEmail: client.clientEmail,
        clientPhone: client.clientPhone,
        clientCity: client.clientCity,
        clientAddress: client.clientAddress,
        subtotal: totals.subtotal,
        discountType: totals.discountType,
        discountValue: totals.discountValue,
        discountAmount: totals.discountAmount,
        total: totals.total,
        paymentTerms: clean(payload.paymentTerms),
        conditions: clean(payload.conditions),
        notes: clean(payload.notes),
        version: 0,
        createdAt: now,
        updatedAt: now,
        items: publicItems(lineItems, nextItemId(quotes)),
      };

      const id = await requestResult(quoteStore.add(record));
      return { ...record, id };
    },
  );
}

async function updateQuote(id, payload) {
  validateQuote(payload, true);
  const quoteId = normalizeId(id);

  return transact(
    [STORE.clients, STORE.services, STORE.quotes],
    'readwrite',
    async (tx) => {
      const clientStore = tx.objectStore(STORE.clients);
      const serviceStore = tx.objectStore(STORE.services);
      const quoteStore = tx.objectStore(STORE.quotes);

      const existing = quoteId ? await requestResult(quoteStore.get(quoteId)) : null;
      if (!existing) throw notFound('Orçamento não encontrado.');

      const expectedVersion = Number(payload.version);
      if (existing.version !== expectedVersion) {
        throw new ApiError(
          'Este orçamento foi alterado em outra janela. Recarregue os dados antes de salvar.',
          { status: 409, code: 'VERSION_CONFLICT' },
        );
      }

      const catalogClientId = normalizeId(payload.clientId);
      const [catalogClient, services, allQuotes] = await Promise.all([
        catalogClientId ? requestResult(clientStore.get(catalogClientId)) : null,
        requestResult(serviceStore.getAll()),
        requestResult(quoteStore.getAll()),
      ]);
      const client = resolveClientSnapshot(payload, catalogClient);
      const serviceIds = new Set(services.map((service) => service.id));
      const lineItems = buildLineItems(payload.items, serviceIds);
      const totals = calculateTotals(lineItems, payload);

      // Keep the code and issuer snapshot from when the quote was created.
      const record = {
        id: existing.id,
        code: existing.code,
        title: clean(payload.title),
        status: payload.status,
        issueDate: payload.issueDate,
        validUntil: payload.validUntil,
        clientId: client.clientId,
        issuerName: existing.issuerName,
        issuerLegalName: existing.issuerLegalName,
        issuerDocument: existing.issuerDocument,
        issuerEmail: existing.issuerEmail,
        issuerPhone: existing.issuerPhone,
        issuerWebsite: existing.issuerWebsite,
        issuerAddress: existing.issuerAddress,
        issuerCity: existing.issuerCity,
        clientName: client.clientName,
        clientContactName: client.clientContactName,
        clientDocument: client.clientDocument,
        clientEmail: client.clientEmail,
        clientPhone: client.clientPhone,
        clientCity: client.clientCity,
        clientAddress: client.clientAddress,
        subtotal: totals.subtotal,
        discountType: totals.discountType,
        discountValue: totals.discountValue,
        discountAmount: totals.discountAmount,
        total: totals.total,
        paymentTerms: clean(payload.paymentTerms),
        conditions: clean(payload.conditions),
        notes: clean(payload.notes),
        version: existing.version + 1,
        createdAt: existing.createdAt,
        updatedAt: nowISO(),
        items: publicItems(lineItems, nextItemId(allQuotes)),
      };

      await requestResult(quoteStore.put(record));
      return record;
    },
  );
}

async function deleteQuote(id) {
  const quoteId = normalizeId(id);
  return transact([STORE.quotes], 'readwrite', async (tx) => {
    const store = tx.objectStore(STORE.quotes);
    const existing = quoteId ? await requestResult(store.get(quoteId)) : null;
    if (!existing) throw notFound('Orçamento não encontrado.');
    await requestResult(store.delete(quoteId));
    return null;
  });
}

export const api = {
  quotePage: (params) => storage(() => quotePage(params)),
  getStudio: () => storage(getStudio),
  updateStudio: (payload) => storage(() => updateStudio(payload)),

  listQuotes: (params) => storage(() => listQuotes(params)),
  getQuote: (id) => storage(() => getQuote(id)),
  createQuote: (payload) => storage(() => createQuote(payload)),
  updateQuote: (id, payload) => storage(() => updateQuote(id, payload)),
  deleteQuote: (id) => storage(() => deleteQuote(id)),

  listClients: (search) => storage(() => listClients(search)),
  createClient: (payload) => storage(() => createClient(payload)),
  updateClient: (id, payload) => storage(() => updateClient(id, payload)),
  deleteClient: (id) => storage(() => deleteClient(id)),

  listServices: (options) => storage(() => listServices(options)),
  createService: (payload) => storage(() => createService(payload)),
  updateService: (id, payload) => storage(() => updateService(id, payload)),
  deleteService: (id) => storage(() => deleteService(id)),
};
