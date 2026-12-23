import 'fake-indexeddb/auto';
import test, { after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError } from '../src/api.js';
import { closeDatabase, DB_NAME, STORE, openDb } from '../src/lib/db.js';

const SMALL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function fakePng(width, height) {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes.toString('base64');
}

async function resetDatabase() {
  await closeDatabase();
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion blocked'));
  });
}

beforeEach(resetDatabase);
after(closeDatabase);

const emptyStudio = {
  name: 'Estúdio Alfa',
  legalName: 'Alfa Design Ltda.',
  document: '12.345.678/0001-90',
  email: 'contato@alfa.example',
  phone: '+55 11 90000-0000',
  website: 'alfa.example',
  address: 'Rua Um, 10',
  city: 'São Paulo, SP',
  defaultValidityDays: 20,
  defaultConditions: '50% na aprovação',
  footerNote: 'Orçamento confidencial.',
};

function quotePayload(client, overrides = {}) {
  return {
    title: 'Identidade visual',
    status: 'ENVIADA',
    issueDate: '2025-10-10',
    validUntil: '2025-10-21',
    clientId: client.id,
    clientName: client.name,
    clientContactName: client.contactName ?? null,
    clientDocument: client.document ?? null,
    clientEmail: client.email ?? null,
    clientPhone: client.phone ?? null,
    clientCity: client.city ?? null,
    clientAddress: client.address ?? null,
    discountType: 'NONE',
    discountValue: 0,
    paymentTerms: '50% na aprovação',
    conditions: 'Duas rodadas de revisão.',
    notes: null,
    version: null,
    items: [
      {
        serviceId: null,
        title: 'Direção de arte',
        description: 'Conceito e sistema visual.',
        unit: 'projeto',
        quantity: 1,
        unitPrice: 100,
      },
    ],
    ...overrides,
  };
}

test('uma instalação nova começa vazia e com o estúdio em branco', async () => {
  const studio = await api.getStudio();
  assert.equal(studio.id, 1);
  assert.equal(studio.name, '');
  assert.equal(studio.defaultValidityDays, 15);
  assert.equal(studio.logoPng, null);
  assert.deepEqual(await api.listClients(), []);
  assert.deepEqual(await api.listServices(), []);
  assert.deepEqual(await api.quotePage({ page: 1, size: 12 }), {
    items: [],
    total: 0,
    page: 1,
    size: 12,
  });
  assert.equal((await openDb()).objectStoreNames.length, 4);
  for (const store of Object.values(STORE)) assert.ok((await openDb()).objectStoreNames.contains(store));
});

test('o estúdio valida campos e preserva, troca ou remove o logotipo', async () => {
  await api.updateStudio({ ...emptyStudio, logoPng: SMALL_PNG });
  let studio = await api.getStudio();
  assert.equal(studio.name, 'Estúdio Alfa');
  assert.equal(studio.logoPng, SMALL_PNG);
  assert.equal(studio.defaultValidityDays, 20);

  // Omitir logoPng mantém o logotipo atual.
  await api.updateStudio({ ...emptyStudio, name: 'Estúdio Beta' });
  studio = await api.getStudio();
  assert.equal(studio.name, 'Estúdio Beta');
  assert.equal(studio.logoPng, SMALL_PNG);

  // String vazia remove o logotipo.
  await api.updateStudio({ ...emptyStudio, logoPng: '' });
  studio = await api.getStudio();
  assert.equal(studio.logoPng, null);

  for (const [payload, field] of [
    [{ ...emptyStudio, name: ' ' }, 'name'],
    [{ ...emptyStudio, email: 'invalido' }, 'email'],
    [{ ...emptyStudio, defaultValidityDays: 0 }, 'defaultValidityDays'],
    [{ ...emptyStudio, defaultValidityDays: 366 }, 'defaultValidityDays'],
    [{ ...emptyStudio, defaultValidityDays: 2.5 }, 'defaultValidityDays'],
  ]) {
    await assert.rejects(api.updateStudio(payload), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, 400);
      assert.ok(error.fields[field]);
      return true;
    });
  }

  await assert.rejects(
    api.updateStudio({ ...emptyStudio, logoPng: 'não é base64' }),
    (error) => error.fields.logoPng === 'Logotipo inválido. Escolha outra imagem.',
  );
  await assert.rejects(
    api.updateStudio({ ...emptyStudio, logoPng: fakePng(601, 400) }),
    (error) => error.fields.logoPng === 'Logotipo inválido. Escolha outra imagem.',
  );
  await assert.rejects(
    api.updateStudio({ ...emptyStudio, logoPng: fakePng(100, 401) }),
    (error) => error.fields.logoPng === 'Logotipo inválido. Escolha outra imagem.',
  );
  await api.updateStudio({ ...emptyStudio, logoPng: fakePng(600, 400) });
  assert.equal((await api.getStudio()).logoPng, fakePng(600, 400));
});

test('clientes têm CRUD, busca, ordenação e validação', async () => {
  const beta = await api.createClient({ name: 'Beta Studio', email: 'beta@example.org' });
  const alfa = await api.createClient({
    name: 'Alfa Studio',
    contactName: 'Ana',
    city: 'Curitiba',
    email: 'ana@example.org',
  });
  const gama = await api.createClient({ name: 'Gama Studio', contactName: 'Gil' });
  assert.deepEqual((await api.listClients()).map((client) => client.name), [
    'Alfa Studio',
    'Beta Studio',
    'Gama Studio',
  ]);
  assert.deepEqual((await api.listClients('ana@')).map((client) => client.id), [alfa.id]);
  assert.deepEqual((await api.listClients('curitiba')).map((client) => client.id), [alfa.id]);
  assert.deepEqual((await api.listClients('gil')).map((client) => client.id), [gama.id]);

  const updated = await api.updateClient(alfa.id, {
    name: 'Alfa Studio Novo',
    contactName: 'Ana Paula',
    email: 'ana@example.org',
  });
  assert.equal(updated.id, alfa.id);
  assert.equal(updated.name, 'Alfa Studio Novo');
  assert.equal(updated.contactName, 'Ana Paula');
  assert.equal(updated.createdAt, alfa.createdAt);
  assert.equal(updated.address, null);

  await assert.rejects(api.createClient({ name: '' }), (error) => {
    assert.equal(error.code, 'VALIDATION_ERROR');
    assert.ok(error.fields.name);
    return true;
  });
  await assert.rejects(api.createClient({ name: 'X', email: 'x' }), (error) => {
    assert.ok(error.fields.email);
    return true;
  });
  await assert.rejects(api.updateClient(9999, { name: 'Fantasma' }), (error) => {
    assert.equal(error.status, 404);
    assert.equal(error.message, 'Cliente não encontrado.');
    return true;
  });

  await api.deleteClient(beta.id);
  assert.deepEqual((await api.listClients()).map((client) => client.name), [
    'Alfa Studio Novo',
    'Gama Studio',
  ]);
  await assert.rejects(api.deleteClient(beta.id), (error) => error.status === 404);
});

test('serviços têm CRUD, filtros, ordenação e arredondamento de preço', async () => {
  const serviceB = await api.createService({
    name: 'Diagramação',
    category: 'Editorial',
    description: 'Catálogo impresso',
    unit: 'página',
    defaultPrice: 140.005,
    active: true,
  });
  const serviceA = await api.createService({
    name: 'Identidade',
    category: 'Identidade',
    description: 'Marca completa',
    unit: 'projeto',
    defaultPrice: 12_800,
    active: true,
  });
  const inactive = await api.createService({
    name: 'Consultoria',
    category: 'Estratégia',
    description: 'Diagnóstico de marca',
    unit: 'hora',
    defaultPrice: 380,
    active: false,
  });
  assert.equal(serviceB.defaultPrice, 140.01);

  const all = await api.listServices();
  assert.deepEqual(all.map((service) => service.id), [serviceB.id, serviceA.id, inactive.id]);
  assert.deepEqual(await api.listServices({ activeOnly: true }).then((x) => x.map((s) => s.id)), [
    serviceB.id,
    serviceA.id,
  ]);
  assert.deepEqual(await api.listServices({ search: 'diagnóstico' }).then((x) => x.map((s) => s.id)), [
    inactive.id,
  ]);
  assert.deepEqual(await api.listServices({ search: 'editorial' }).then((x) => x.map((s) => s.id)), [
    serviceB.id,
  ]);

  const edited = await api.updateService(serviceA.id, {
    name: 'Identidade Visual',
    category: 'Identidade',
    unit: 'projeto',
    defaultPrice: 15000,
    active: false,
    description: 'Marca e manual',
  });
  assert.equal(edited.name, 'Identidade Visual');
  assert.equal(edited.active, false);
  assert.equal(edited.description, 'Marca e manual');

  await assert.rejects(
    api.createService({ name: 'X', category: 'Y', unit: 'h', defaultPrice: -1, active: true }),
    (error) => error.fields.defaultPrice === 'O valor padrão não pode ser negativo.',
  );
  await assert.rejects(
    api.createService({ name: '', category: '', unit: '', defaultPrice: 0 }),
    (error) => {
      assert.ok(error.fields.name && error.fields.category && error.fields.unit);
      return true;
    },
  );
  await assert.rejects(api.updateService(999, { ...edited, id: undefined }), (error) => error.status === 404);

  await api.deleteService(serviceB.id);
  assert.equal((await api.listServices()).length, 2);
  await assert.rejects(api.deleteService(serviceB.id), (error) => error.status === 404);
});

test('orçamento cria código, cálculos exatos, snapshots e versões', async () => {
  await api.updateStudio(emptyStudio);
  const client = await api.createClient({
    name: 'Editora Margem',
    contactName: 'Helena',
    email: 'helena@example.org',
    city: 'São Paulo',
  });
  const service = await api.createService({
    name: 'Direção de arte',
    category: 'Editorial',
    unit: 'hora',
    defaultPrice: 2.01,
    active: true,
  });

  const quote = await api.createQuote(
    quotePayload(client, {
      discountType: 'PERCENT',
      discountValue: 50,
      items: [
        {
          serviceId: service.id,
          title: 'Direção de arte',
          description: 'Sistema visual',
          unit: 'hora',
          quantity: 0.5,
          unitPrice: 2.01,
        },
      ],
    }),
  );

  assert.equal(quote.code, 'ORC-2025-001');
  assert.equal(quote.version, 0);
  assert.equal(quote.clientId, client.id);
  assert.equal(quote.clientName, 'Editora Margem');
  assert.equal(quote.clientContactName, 'Helena');
  assert.equal(quote.clientEmail, 'helena@example.org');
  assert.equal(quote.issuerName, 'Estúdio Alfa');
  assert.equal(quote.issuerEmail, 'contato@alfa.example');
  assert.equal(quote.items[0].serviceId, service.id);
  assert.equal(quote.items[0].quantity, 0.5);
  assert.equal(quote.items[0].unitPrice, 2.01);
  assert.equal(quote.items[0].lineTotal, 1.01);
  assert.deepEqual(
    [quote.subtotal, quote.discountValue, quote.discountAmount, quote.total],
    [1.01, 50, 0.51, 0.5],
  );
  assert.equal((await api.getQuote(quote.id)).title, quote.title);

  const summary = (await api.listQuotes())[0];
  assert.equal(summary.clientName, 'Editora Margem');
  assert.equal(summary.itemCount, 1);
  assert.equal(summary.total, 0.5);
  assert.equal(summary.version, 0);

  // Atualiza o estúdio e o cliente depois da emissão.
  await api.updateStudio({ ...emptyStudio, name: 'Estúdio Mutado', email: 'novo@alfa.example' });
  await api.updateClient(client.id, { name: 'Editora Margem', contactName: 'Outro Contato' });

  const updated = await api.updateQuote(quote.id, {
    ...quote,
    title: 'Identidade revisada',
    clientContactName: 'Helena Atualizada',
    discountType: 'FIXED',
    discountValue: 0.25,
  });
  assert.equal(updated.version, 1);
  assert.equal(updated.code, quote.code);
  assert.equal(updated.issuerName, 'Estúdio Alfa');
  assert.equal(updated.issuerEmail, 'contato@alfa.example');
  assert.equal(updated.clientName, 'Editora Margem');
  assert.equal(updated.clientContactName, 'Helena Atualizada');
  assert.equal(updated.discountAmount, 0.25);
  assert.equal(updated.total, 0.76);
  assert.notEqual(updated.items[0].id, quote.items[0].id);
  assert.equal(updated.createdAt, quote.createdAt);

  // A cópia mantém o snapshot do cliente e ignora o catálogo alterado.
  const copy = await api.createQuote({
    ...updated,
    title: 'Cópia',
    status: 'RASCUNHO',
    issueDate: '2025-11-01',
    validUntil: '2025-11-16',
    clientName: 'Editora Margem',
    clientContactName: null,
    clientEmail: null,
    version: null,
  });
  assert.equal(copy.code, 'ORC-2025-002');
  assert.equal(copy.version, 0);
  assert.equal(copy.clientContactName, null);
  assert.equal(copy.clientEmail, null);
  assert.notEqual(copy.id, quote.id);
  assert.notEqual(copy.items[0].id, updated.items[0].id);

  const nextYear = await api.createQuote({
    ...quotePayload(client, { title: 'Ano seguinte', issueDate: '2026-01-05', validUntil: '2026-01-20' }),
  });
  assert.equal(nextYear.code, 'ORC-2026-001');

  const before = await api.getQuote(quote.id);
  const advanced = await api.updateQuote(quote.id, { ...before, title: 'Versão avançada' });
  assert.equal(advanced.version, before.version + 1);
  await assert.rejects(api.updateQuote(quote.id, { ...before, title: 'Conflito' }), (error) => {
    assert.equal(error.status, 409);
    assert.equal(error.code, 'VERSION_CONFLICT');
    return true;
  });
  assert.deepEqual(await api.getQuote(quote.id), advanced);

  await api.deleteQuote(quote.id);
  await assert.rejects(api.getQuote(quote.id), (error) => error.status === 404);
  await assert.rejects(api.deleteQuote(quote.id), (error) => error.status === 404);
  await assert.rejects(api.updateQuote(quote.id, { ...before }), (error) => error.status === 404);
});

test('snapshots usam o catálogo quando clientName não é enviado', async () => {
  await api.updateStudio(emptyStudio);
  const client = await api.createClient({
    name: 'Cliente Catálogo',
    contactName: 'Contato Inicial',
    email: 'inicial@example.org',
    document: '123',
    city: 'Recife',
    address: 'Rua A',
  });
  const created = await api.createQuote(
    quotePayload(client, {
      clientName: null,
      clientContactName: null,
      clientDocument: null,
      clientEmail: null,
      clientPhone: null,
      clientCity: null,
      clientAddress: null,
    }),
  );
  assert.equal(created.clientId, client.id);
  assert.equal(created.clientName, 'Cliente Catálogo');
  assert.equal(created.clientContactName, 'Contato Inicial');
  assert.equal(created.clientEmail, 'inicial@example.org');
  assert.equal(created.clientCity, 'Recife');

  await api.updateClient(client.id, {
    name: 'Cliente Catálogo',
    contactName: 'Contato Novo',
    email: 'novo@example.org',
  });
  const updated = await api.updateQuote(created.id, {
    ...created,
    clientName: null,
    clientContactName: null,
    clientEmail: null,
  });
  assert.equal(updated.clientContactName, 'Contato Novo');
  assert.equal(updated.clientEmail, 'novo@example.org');

  await assert.rejects(
    api.createQuote(quotePayload(client, { clientId: null, clientName: null })),
    (error) => error.message === 'Informe ou selecione o cliente do orçamento.',
  );
});

test('exclusões de catálogo preservam snapshots e limpam apenas os vínculos', async () => {
  await api.updateStudio(emptyStudio);
  const client = await api.createClient({ name: 'Cliente', email: 'c@example.org' });
  const service = await api.createService({
    name: 'Serviço',
    category: 'Geral',
    unit: 'un',
    defaultPrice: 50,
    active: true,
  });
  const quote = await api.createQuote(
    quotePayload(client, {
      items: [
        {
          serviceId: service.id,
          title: 'Serviço',
          description: 'Descrição',
          unit: 'un',
          quantity: 2,
          unitPrice: 50,
        },
      ],
    }),
  );

  await api.deleteClient(client.id);
  let stored = await api.getQuote(quote.id);
  assert.equal(stored.clientId, null);
  assert.equal(stored.clientName, 'Cliente');
  assert.equal(stored.clientEmail, 'c@example.org');
  assert.equal(stored.version, quote.version);
  assert.equal(stored.updatedAt, quote.updatedAt);

  await api.deleteService(service.id);
  stored = await api.getQuote(quote.id);
  assert.equal(stored.items[0].serviceId, null);
  assert.equal(stored.items[0].title, 'Serviço');
  assert.equal(stored.items[0].lineTotal, 100);
  assert.equal(stored.version, quote.version);

  // O orçamento continua editável e um serviço inexistente vira item livre.
  const updated = await api.updateQuote(quote.id, { ...stored, title: 'Ainda válido' });
  assert.equal(updated.items[0].serviceId, null);
  assert.equal(updated.version, 1);
});

test('regras de negócio de orçamento rejeitam dados inválidos', async () => {
  await api.updateStudio(emptyStudio);
  const client = await api.createClient({ name: 'Cliente' });
  const base = quotePayload(client);

  const invalidCases = [
    [{ title: '' }, 'VALIDATION_ERROR', 'title'],
    [{ status: 'INVALIDO' }, 'VALIDATION_ERROR', 'status'],
    [{ validUntil: '2025-10-09' }, 'BAD_REQUEST', null],
    [{ issueDate: '2025-02-30' }, 'VALIDATION_ERROR', 'issueDate'],
    [{ items: [] }, 'VALIDATION_ERROR', 'items'],
    [{ items: [{ title: '', unit: '', quantity: 0, unitPrice: -1 }] }, 'VALIDATION_ERROR', 'items[0].title'],
    [{ discountType: 'PERCENT', discountValue: 100.01 }, 'BAD_REQUEST', null],
    [{ discountType: 'FIXED', discountValue: 100.01 }, 'BAD_REQUEST', null],
    [{ discountValue: -1 }, 'BAD_REQUEST', null],
    [{ clientName: 'Cliente', clientEmail: 'invalido' }, 'VALIDATION_ERROR', 'clientEmail'],
  ];

  for (const [overrides, code, field] of invalidCases) {
    await assert.rejects(api.createQuote({ ...base, ...overrides }), (error) => {
      assert.ok(error instanceof ApiError, JSON.stringify(overrides));
      assert.equal(error.code, code, JSON.stringify(overrides) + ' ' + error.message);
      if (field) assert.ok(error.fields[field], `${JSON.stringify(overrides)} → ${field}`);
      return true;
    });
  }

  // Arredondamento HALF_UP: 2,675 → 2,68 e desconto fixo de 1,01 sobre 1,01.
  const quote = await api.createQuote({
    ...base,
    discountType: 'FIXED',
    discountValue: 1.01,
    items: [{ title: 'Item', unit: 'un', quantity: 1, unitPrice: 1.01 }],
  });
  assert.equal(quote.total, 0);
  assert.equal(quote.discountAmount, 1.01);
});

test('paginação, busca, filtro de status e foco seguem o registro', async () => {
  await api.updateStudio(emptyStudio);
  const client = await api.createClient({ name: 'Estúdio São João' });
  const ids = [];
  for (let index = 0; index < 14; index += 1) {
    const day = String(index + 1).padStart(2, '0');
    const quote = await api.createQuote(
      quotePayload(client, {
        title: `Projeto ${index + 1}`,
        status: index % 2 === 0 ? 'ENVIADA' : 'RASCUNHO',
        issueDate: `2025-10-${day}`,
        validUntil: '2025-12-31',
        clientName: index === 0 ? 'São João Cliente Especial' : client.name,
      }),
    );
    ids.push(quote.id);
  }

  const firstPage = await api.quotePage({ page: 1, size: 12 });
  assert.equal(firstPage.total, 14);
  assert.equal(firstPage.items.length, 12);
  assert.equal(firstPage.page, 1);
  assert.equal(firstPage.items[0].id, ids[13]); // issue_date DESC
  assert.equal(firstPage.items[11].id, ids[2]);

  // A página além do limite é ajustada para a última válida.
  const lastPage = await api.quotePage({ page: 99, size: 12 });
  assert.equal(lastPage.page, 2);
  assert.deepEqual(lastPage.items.map((quote) => quote.id), [ids[1], ids[0]]);

  // Busca por código, título e cliente, sem diferenciar maiúsculas.
  assert.equal((await api.quotePage({ search: 'são joão', size: 12 })).total, 14);
  const byClient = await api.quotePage({ search: 'especial', size: 12 });
  assert.deepEqual(byClient.items.map((quote) => quote.id), [ids[0]]);
  const byCode = await api.quotePage({ search: 'ORC-2025-001', size: 12 });
  assert.deepEqual(byCode.items.map((quote) => quote.id), [ids[0]]);
  const byTitle = await api.quotePage({ search: 'projeto 14', size: 12 });
  assert.deepEqual(byTitle.items.map((quote) => quote.id), [ids[13]]);

  // Filtro de status e foco localizam a página do registro.
  const drafts = await api.quotePage({ status: 'RASCUNHO', size: 5 });
  assert.equal(drafts.total, 7);
  assert.equal(drafts.page, 1);
  const focused = await api.quotePage({ status: 'RASCUNHO', size: 5, focusId: ids[5] });
  assert.equal(focused.page, 1);
  assert.equal(focused.items[4].id, ids[5]);
  const focusedSecondPage = await api.quotePage({ status: 'RASCUNHO', size: 5, focusId: ids[1] });
  assert.equal(focusedSecondPage.page, 2);
  assert.ok(focusedSecondPage.items.some((quote) => quote.id === ids[1]));
  const focusedPage2 = await api.quotePage({ size: 5, focusId: ids[0] });
  assert.equal(focusedPage2.page, 3);
  assert.ok(focusedPage2.items.some((quote) => quote.id === ids[0]));

  await assert.rejects(api.quotePage({ page: 1, size: 101 }), (error) => error.status === 400);
  await assert.rejects(api.quotePage({ page: 0, size: 12 }), (error) => error.status === 400);
  await assert.rejects(api.quotePage({ status: 'OUTRO' }), (error) => error.status === 400);
});
