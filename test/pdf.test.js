import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPdfMoney,
  generateQuotePdf,
  quotePdfFilename,
} from '../src/lib/pdf.js';

// A valid 1x1 transparent PNG.
const SMALL_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function decodePdfString(raw) {
  const bytes = [];
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index];
    if (char !== '\\') {
      bytes.push(raw.charCodeAt(index) & 0xff);
      continue;
    }
    const next = raw[index + 1];
    if (next === undefined) break;
    if (/[0-7]/.test(next)) {
      let octal = next;
      for (let extra = 0; extra < 2 && /[0-7]/.test(raw[index + 2] ?? ''); extra += 1) {
        index += 1;
        octal += raw[index + 1];
      }
      index += 1;
      bytes.push(parseInt(octal, 8) & 0xff);
      continue;
    }
    index += 1;
    if (next === 'n') bytes.push(10);
    else if (next === 'r') bytes.push(13);
    else if (next === 't') bytes.push(9);
    else if (next === 'b') bytes.push(8);
    else if (next === 'f') bytes.push(12);
    else if (next === '\r' || next === '\n') {
      if (next === '\r' && raw[index + 1] === '\n') index += 1;
    } else bytes.push(next.charCodeAt(0) & 0xff);
  }
  return new TextDecoder('windows-1252').decode(Uint8Array.from(bytes));
}

/** Extract visible text operators from an uncompressed jsPDF document. */
function pdfText(doc) {
  const source = Buffer.from(doc.output('arraybuffer')).toString('latin1');
  const chunks = [];
  for (const match of source.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/g)) {
    chunks.push(decodePdfString(match[1]));
  }
  return chunks.join('\n');
}

/** Split extracted text into per-page chunks before each footer line. */
function pdfPages(doc) {
  const text = pdfText(doc);
  const matches = [...text.matchAll(/Página (\d+) de (\d+)/g)];
  if (!matches.length) return [text];
  const pages = [];
  let cursor = 0;
  for (const match of matches) {
    pages.push(text.slice(cursor, match.index));
    cursor = match.index + match[0].length;
  }
  return pages;
}

function baseQuote(overrides = {}) {
  return {
    code: 'ORC-2026-001',
    title: 'Identidade visual',
    status: 'APROVADA',
    issueDate: '2025-10-10',
    validUntil: '2025-10-21',
    issuerName: 'Estúdio Fólio',
    issuerLegalName: 'Fólio Design Ltda.',
    issuerDocument: '42.815.930/0001-64',
    issuerEmail: 'contato@folio.example',
    issuerPhone: '+55 11 90000-0000',
    issuerWebsite: 'folio.example',
    issuerAddress: 'Rua Aspicuelta, 412',
    issuerCity: 'São Paulo, SP',
    clientName: 'Editora Margem',
    clientContactName: 'Helena Duarte',
    clientDocument: '19.442.108/0001-22',
    clientEmail: 'helena@margem.example',
    clientPhone: '+55 11 3814-9012',
    clientCity: 'São Paulo, SP',
    clientAddress: 'Rua Harmonia, 880',
    subtotal: 1234.5,
    discountType: 'PERCENT',
    discountValue: 12.5,
    discountAmount: 154.31,
    total: 1080.19,
    paymentTerms: '50% na aprovação e 50% na entrega.',
    conditions: 'Duas rodadas de revisão incluídas.',
    notes: 'Prazo de 15 dias úteis.',
    items: [
      {
        title: 'Diagramação de catálogo',
        description: 'Paginação, tratamento de imagens e fechamento em PDF/X-1a.',
        unit: 'página',
        quantity: 1.5,
        unitPrice: 1234.5,
        lineTotal: 1234.5,
      },
    ],
    ...overrides,
  };
}

test('formatação do PDF segue o idioma e o padrão brasileiro', () => {
  assert.equal(formatPdfMoney(1234.5, false), 'R$ 1.234,50');
  assert.equal(formatPdfMoney(1234.5, true), 'R$ 1,234.50');
  assert.equal(formatPdfMoney(0, false), 'R$ 0,00');
  assert.equal(quotePdfFilename({ code: 'ORC-2026-001' }, false), 'orcamento-orc-2026-001.pdf');
  assert.equal(quotePdfFilename({ code: 'ORC-2026-001' }, true), 'quote-orc-2026-001.pdf');
  assert.equal(quotePdfFilename({}, true), 'quote-orcamento.pdf');
});

test('PDF em português segue o layout editorial A4 e o snapshot do orçamento', () => {
  const quote = baseQuote();
  const doc = generateQuotePdf(quote, {
    footerNote: 'Orçamento confidencial.',
    english: false,
    compress: false,
  });
  assert.equal(doc.internal.pageSize.getWidth().toFixed(2), '595.28');
  assert.equal(doc.internal.pageSize.getHeight().toFixed(2), '841.89');
  assert.equal(doc.getNumberOfPages(), 1);

  const text = pdfText(doc);
  for (const expected of [
    'ESPAÇO LOGO',
    'SVG',
    'ORC-2026-001',
    'APROVADA',
    'Identidade visual',
    'Emissão: 10/10/2025',
    'Validade: 21/10/2025',
    'DE / EMISSOR',
    'PARA / CLIENTE',
    'Estúdio Fólio',
    'Fólio Design Ltda.',
    '42.815.930/0001-64',
    'Rua Aspicuelta, 412',
    'São Paulo, SP',
    'contato@folio.example  •  +55 11 90000-0000',
    'folio.example',
    'Editora Margem',
    'Helena Duarte',
    '19.442.108/0001-22',
    'Rua Harmonia, 880',
    'helena@margem.example  •  +55 11 3814-9012',
    'ITEM / DESCRIÇÃO',
    'QTD.',
    'UNID.',
    'UNITÁRIO',
    'SUBTOTAL',
    'Diagramação de catálogo',
    'Paginação, tratamento de imagens e fechamento em',
    'PDF/X-1a.',
    '1,5',
    'página',
    'R$ 1.234,50',
    'Desconto (12,5%)',
    '- R$ 154,31',
    'TOTAL',
    'R$ 1.080,19',
    'CONDIÇÕES DE PAGAMENTO',
    '50% na aprovação e 50% na entrega.',
    'CONDIÇÕES GERAIS',
    'Duas rodadas de revisão incluídas.',
    'OBSERVAÇÕES',
    'Prazo de 15 dias úteis.',
    'Orçamento confidencial.',
    'Página 1 de 1',
  ]) {
    assert.ok(text.includes(expected), `PDF sem o texto: ${expected}`);
  }
  assert.ok(!text.includes('Page 1 of 1'));
  assert.ok(!text.includes('Discount'));
  assert.ok(text.indexOf('DE / EMISSOR') < text.indexOf('ITEM / DESCRIÇÃO'));
  assert.ok(text.indexOf('ITEM / DESCRIÇÃO') < text.indexOf('TOTAL'));
});

test('PDF em inglês traduz rótulos, status, datas, números e rodapé', () => {
  const quote = baseQuote({ status: 'ENVIADA' });
  const doc = generateQuotePdf(quote, {
    footerNote: 'Confidential quote.',
    english: true,
    compress: false,
  });
  const text = pdfText(doc);
  for (const expected of [
    'LOGO',
    'SENT',
    'Issued: 10/10/2025',
    'Valid until: 10/21/2025',
    'FROM / ISSUER',
    'TO / CLIENT',
    'ITEM / DESCRIPTION',
    'QTY.',
    'UNIT',
    'UNIT PRICE',
    '1.5',
    'R$ 1,234.50',
    'Discount (12.5%)',
    '- R$ 154.31',
    'R$ 1,080.19',
    'PAYMENT TERMS',
    'GENERAL TERMS',
    'NOTES',
    'Confidential quote.',
    'Page 1 of 1',
  ]) {
    assert.ok(text.includes(expected), `PDF sem o texto: ${expected}`);
  }
  assert.ok(!text.includes('Página 1 de 1'));
  assert.ok(!text.includes('Emissão:'));
});

test('desconto fixo, ausência de desconto e campos opcionais vazios', () => {
  const fixed = generateQuotePdf(
    baseQuote({
      discountType: 'FIXED',
      discountValue: 200,
      discountAmount: 200,
      total: 1034.5,
    }),
    { compress: false },
  );
  const fixedText = pdfText(fixed);
  assert.ok(fixedText.includes('Desconto'));
  assert.ok(!fixedText.includes('Desconto ('));
  assert.ok(fixedText.includes('- R$ 200,00'));
  assert.ok(fixedText.includes('R$ 1.034,50'));

  const none = generateQuotePdf(
    baseQuote({
      discountType: 'NONE',
      discountValue: 0,
      discountAmount: 0,
      total: 1234.5,
      paymentTerms: null,
      conditions: 'Somente condições gerais.',
      notes: null,
    }),
    { compress: false },
  );
  const noneText = pdfText(none);
  assert.ok(!noneText.includes('Desconto'));
  assert.ok(!noneText.includes('CONDIÇÕES DE PAGAMENTO'));
  assert.ok(noneText.includes('CONDIÇÕES GERAIS'));
  assert.ok(!noneText.includes('OBSERVAÇÕES'));
  assert.ok(noneText.includes('ORC-2026-001\nPágina 1 de 1'));

  const zeroDiscount = generateQuotePdf(
    baseQuote({ discountType: 'FIXED', discountValue: 0, discountAmount: 0 }),
    { compress: false },
  );
  assert.ok(!pdfText(zeroDiscount).includes('Desconto'));
});

test('logotipo PNG é embutido sem placeholder e sem logo o PDF continua válido', () => {
  const withLogo = generateQuotePdf(baseQuote(), {
    logoPng: SMALL_PNG,
    compress: false,
  });
  const withLogoText = pdfText(withLogo);
  assert.ok(!withLogoText.includes('ESPAÇO LOGO'));
  const raw = Buffer.from(withLogo.output('arraybuffer')).toString('latin1');
  assert.ok(raw.includes('/Subtype /Image'));

  const invalidLogo = generateQuotePdf(baseQuote(), {
    logoPng: 'iVBORw0KGgo=',
    compress: false,
  });
  assert.ok(pdfText(invalidLogo).includes('ESPAÇO LOGO'));
});

test('itens longos fluem para várias páginas com cabeçalho e rodapé repetidos', () => {
  const items = Array.from({ length: 34 }, (_, index) => ({
    title: `Serviço editorial ${String(index + 1).padStart(2, '0')}`,
    description: 'Planejamento, edição e revisão de textos com acompanhamento semanal.',
    unit: 'hora',
    quantity: 2.5,
    unitPrice: 120,
    lineTotal: 300,
  }));
  const quote = baseQuote({
    discountType: 'NONE',
    discountValue: 0,
    discountAmount: 0,
    subtotal: 10200,
    total: 10200,
    items,
  });
  const doc = generateQuotePdf(quote, { footerNote: 'Rodapé persistente.', compress: false });
  const pages = doc.getNumberOfPages();
  assert.ok(pages >= 2, `esperava várias páginas, recebeu ${pages}`);

  const text = pdfText(doc);
  assert.equal((text.match(/Rodapé persistente\./g) || []).length, pages);
  for (let page = 1; page <= pages; page += 1) {
    assert.ok(text.includes(`Página ${page} de ${pages}`));
  }
  const pageChunks = pdfPages(doc);
  assert.equal(pageChunks.length, pages);
  for (const chunk of pageChunks) {
    if (chunk.includes('Serviço editorial')) assert.ok(chunk.includes('ITEM / DESCRIÇÃO'));
  }
  assert.ok((text.match(/ITEM \/ DESCRIÇÃO/g) || []).length >= 2);
  assert.ok(text.includes('Serviço editorial 01'));
  assert.ok(text.includes('Serviço editorial 34'));
  assert.ok(text.includes('R$ 10.200,00'));
});

test('um único item muito longo ocupa várias páginas sem perder valores ou rodapé', () => {
  const description = Array.from(
    { length: 150 },
    (_, index) => `Entregável ${String(index + 1).padStart(3, '0')} detalhado para revisão editorial.`,
  ).join('\n');
  const quote = baseQuote({
    discountType: 'NONE',
    discountValue: 0,
    discountAmount: 0,
    subtotal: 500,
    total: 500,
    items: [
      {
        title: 'Projeto editorial completo',
        description,
        unit: 'projeto',
        quantity: 1,
        unitPrice: 500,
        lineTotal: 500,
      },
    ],
  });
  const doc = generateQuotePdf(quote, { compress: false });
  const pages = doc.getNumberOfPages();
  assert.ok(pages >= 2);
  const text = pdfText(doc);
  const pageChunks = pdfPages(doc);
  assert.equal(pageChunks.length, pages);
  for (const chunk of pageChunks) {
    if (chunk.includes('Entregável') || chunk.includes('Projeto editorial completo')) {
      assert.ok(chunk.includes('ITEM / DESCRIÇÃO'));
    }
  }
  assert.ok((text.match(/ITEM \/ DESCRIÇÃO/g) || []).length >= 2);
  assert.ok(text.includes('Entregável 001'));
  assert.ok(text.includes('Entregável 150'));
  assert.ok(text.includes('Projeto editorial completo'));
  assert.ok(text.includes('R$ 500,00'));
  assert.ok(text.includes(`Página 1 de ${pages}`));
  assert.ok(text.includes(`Página ${pages} de ${pages}`));
});

test('condições longas quebram entre páginas preservando títulos e numeração', () => {
  const notes = Array.from(
    { length: 95 },
    (_, index) => `Nota contratual ${String(index + 1).padStart(2, '0')} com detalhes adicionais.`,
  ).join('\n');
  const doc = generateQuotePdf(baseQuote({ notes }), { compress: false });
  const pages = doc.getNumberOfPages();
  assert.ok(pages >= 2);
  const text = pdfText(doc);
  assert.ok(text.includes('OBSERVAÇÕES'));
  assert.ok(text.includes('Nota contratual 01'));
  assert.ok(text.includes('Nota contratual 95'));
  assert.ok(text.includes(`Página ${pages} de ${pages}`));
});
