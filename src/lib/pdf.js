import { jsPDF } from 'jspdf';

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42;
const CONTENT_W = PAGE_W - MARGIN * 2;
const CONTENT_BOTTOM = PAGE_H - 54;
const FOOTER_RULE_Y = PAGE_H - 38;
const FOOTER_TEXT_Y = PAGE_H - 26;
const TABLE_HEADER_H = 21;

const PAPER_BG = [247, 244, 238];
const INK = [28, 27, 24];
const MUTED = [102, 99, 92];
const RULE = [214, 208, 196];
const TABLE_HEAD_BG = [236, 231, 222];
const LOGO_BG = [242, 238, 230];

const FONT = {
  label: { family: 'helvetica', style: 'bold', size: 7.5, color: MUTED },
  small: { family: 'helvetica', style: 'normal', size: 8.5, color: MUTED },
  body: { family: 'helvetica', style: 'normal', size: 9.2, color: INK },
  bodyBold: { family: 'helvetica', style: 'bold', size: 9.2, color: INK },
  title: { family: 'times', style: 'normal', size: 22, color: INK },
  code: { family: 'courier', style: 'normal', size: 9, color: MUTED },
  issuer: { family: 'helvetica', style: 'bold', size: 11, color: INK },
  total: { family: 'times', style: 'bold', size: 15, color: INK },
  logoSlot: { family: 'courier', style: 'normal', size: 6.5, color: MUTED },
};

const COLUMN_RATIOS = [4.3, 1.0, 1.0, 1.5, 1.6];
const COLUMNS = (() => {
  const total = COLUMN_RATIOS.reduce((sum, ratio) => sum + ratio, 0);
  let x = MARGIN;
  return COLUMN_RATIOS.map((ratio) => {
    const width = (CONTENT_W * ratio) / total;
    const column = { x, width };
    x += width;
    return column;
  });
})();

const LOCALE_FORMATTERS = {
  en: {
    money: new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    quantity: new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }),
    percent: new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }),
  },
  pt: {
    money: new Intl.NumberFormat('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    quantity: new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }),
    percent: new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }),
  },
};

function hasText(value) {
  return value !== null && value !== undefined && String(value).trim() !== '';
}

function nonNull(value) {
  return value === null || value === undefined ? '' : String(value);
}

function formatters(english) {
  return LOCALE_FORMATTERS[english ? 'en' : 'pt'];
}

export function formatPdfMoney(value, english = false) {
  const number = Number(value);
  return `R$ ${formatters(english).money.format(Number.isFinite(number) ? number : 0)}`;
}

function formatPdfQuantity(value, english = false) {
  const number = Number(value);
  return formatters(english).quantity.format(Number.isFinite(number) ? number : 0);
}

function formatPdfPercent(value, english = false) {
  const number = Number(value);
  return formatters(english).percent.format(Number.isFinite(number) ? number : 0);
}

function formatPdfDate(isoDate, english = false) {
  if (!hasText(isoDate)) return '—';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return String(isoDate);
  const [year, month, day] = parts;
  return english ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
}

function statusLabel(status, english) {
  if (english) {
    return (
      {
        RASCUNHO: 'DRAFT',
        ENVIADA: 'SENT',
        APROVADA: 'APPROVED',
        RECUSADA: 'DECLINED',
        EXPIRADA: 'EXPIRED',
      }[status] || nonNull(status)
    );
  }
  return nonNull(status || 'RASCUNHO').toLocaleUpperCase('pt-BR');
}

function labels(english) {
  return {
    logoSlot: english ? 'LOGO\nSVG' : 'ESPAÇO LOGO\nSVG',
    issued: english ? 'Issued: ' : 'Emissão: ',
    valid: english ? 'Valid until: ' : 'Validade: ',
    from: english ? 'FROM / ISSUER' : 'DE / EMISSOR',
    to: english ? 'TO / CLIENT' : 'PARA / CLIENTE',
    itemDesc: english ? 'ITEM / DESCRIPTION' : 'ITEM / DESCRIÇÃO',
    qty: english ? 'QTY.' : 'QTD.',
    unit: english ? 'UNIT' : 'UNID.',
    unitPrice: english ? 'UNIT PRICE' : 'UNITÁRIO',
    subtotal: 'SUBTOTAL',
    discountPercent: (value) =>
      english ? `Discount (${value}%)` : `Desconto (${value}%)`,
    discount: english ? 'Discount' : 'Desconto',
    total: 'TOTAL',
    paymentTerms: english ? 'PAYMENT TERMS' : 'CONDIÇÕES DE PAGAMENTO',
    generalTerms: english ? 'GENERAL TERMS' : 'CONDIÇÕES GERAIS',
    notes: english ? 'NOTES' : 'OBSERVAÇÕES',
    page: (page, total) => (english ? `Page ${page} of ${total}` : `Página ${page} de ${total}`),
    noItems: english ? 'No items added.' : 'Nenhum item adicionado.',
  };
}

function setFont(doc, font) {
  doc.setFont(font.family, font.style);
  doc.setFontSize(font.size);
  doc.setTextColor(...font.color);
}

function drawText(doc, value, x, y, font, align = 'left') {
  setFont(doc, font);
  doc.text(String(value), x, y, { align });
}

function wrapLines(doc, value, width, font) {
  setFont(doc, font);
  return String(value)
    .split(/\r?\n/)
    .flatMap((segment) => {
      if (segment === '') return [''];
      const lines = doc.splitTextToSize(segment, width);
      return Array.isArray(lines) ? lines : [lines];
    });
}

function paintBackground(doc) {
  doc.setFillColor(...PAPER_BG);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');
}

function addPage(ctx) {
  ctx.doc.addPage('a4', 'portrait');
  paintBackground(ctx.doc);
  ctx.y = MARGIN;
}

function drawRule(doc, y, color = RULE, width = 0.75) {
  doc.setDrawColor(...color);
  doc.setLineWidth(width);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
}

function addDivider(ctx, spacingAfter) {
  drawRule(ctx.doc, ctx.y);
  ctx.y += spacingAfter;
}

function joinInline(first, second) {
  if (hasText(first) && hasText(second)) return `${first}  •  ${second}`;
  if (hasText(first)) return String(first);
  if (hasText(second)) return String(second);
  return null;
}

function joinLines(first, second) {
  if (hasText(first) && hasText(second)) return `${first}\n${second}`;
  if (hasText(first)) return String(first);
  if (hasText(second)) return String(second);
  return null;
}

function pngDimensions(base64) {
  try {
    const binary = atob(base64);
    if (binary.length < 24) return null;
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    for (let i = 0; i < signature.length; i += 1) {
      if (binary.charCodeAt(i) !== signature[i]) return null;
    }
    const readUint32 = (offset) =>
      ((binary.charCodeAt(offset) << 24) |
        (binary.charCodeAt(offset + 1) << 16) |
        (binary.charCodeAt(offset + 2) << 8) |
        binary.charCodeAt(offset + 3)) >>>
      0;
    const width = readUint32(16);
    const height = readUint32(20);
    return width && height ? { width, height } : null;
  } catch {
    return null;
  }
}

function drawHeader(ctx, quote, logoPng, english, text) {
  const { doc } = ctx;
  const startY = ctx.y;
  const leftW = (CONTENT_W * 1.2) / 4;
  const rightW = CONTENT_W - leftW;
  const rightX = PAGE_W - MARGIN;
  const leftBottom = startY;

  let logoHeight = 48;
  if (hasText(logoPng)) {
    const dimensions = pngDimensions(logoPng);
    if (dimensions) {
      const scale = Math.min(120 / dimensions.width, 64 / dimensions.height);
      const width = dimensions.width * scale;
      logoHeight = dimensions.height * scale;
      try {
        doc.addImage(
          `data:image/png;base64,${logoPng}`,
          'PNG',
          MARGIN,
          startY,
          width,
          logoHeight,
          undefined,
          'FAST',
        );
      } catch {
        drawLogoPlaceholder(ctx, startY, leftW, text);
        logoHeight = 48;
      }
    } else {
      drawLogoPlaceholder(ctx, startY, leftW, text);
    }
  } else {
    drawLogoPlaceholder(ctx, startY, leftW, text);
  }

  let cursor = startY;
  const meta = `${nonNull(quote.code)}   •   ${statusLabel(quote.status, english)}`;
  drawText(doc, meta, rightX, cursor + 9, FONT.code, 'right');
  cursor += 11 + 4;

  const titleLines = wrapLines(doc, nonNull(quote.title), rightW, FONT.title);
  for (const line of titleLines) {
    drawText(doc, line, rightX, cursor + 20, FONT.title, 'right');
    cursor += 25;
  }
  cursor += 8;

  const dates = `${text.issued}${formatPdfDate(quote.issueDate, english)}    |    ${text.valid}${formatPdfDate(quote.validUntil, english)}`;
  drawText(doc, dates, rightX, cursor + 9, FONT.small, 'right');
  cursor += 11;

  const headerHeight = Math.max(48, cursor - startY, logoHeight, leftBottom - startY);
  ctx.y = startY + headerHeight + 18;
  addDivider(ctx, 10);
}

function drawLogoPlaceholder(ctx, top, width, text) {
  const doc = ctx.doc;
  doc.setFillColor(...LOGO_BG);
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.75);
  doc.rect(MARGIN, top, width, 48, 'FD');
  const lines = text.logoSlot.split('\n');
  const lineHeight = 8;
  const block = lines.length * lineHeight;
  let baseline = top + 48 / 2 - block / 2 + 6.5;
  for (const line of lines) {
    drawText(doc, line, MARGIN + width / 2, baseline, FONT.logoSlot, 'center');
    baseline += lineHeight;
  }
}

function partyLayout(ctx, block, width) {
  const doc = ctx.doc;
  let offset = 0;
  const labelY = offset + 7.5;
  offset += 10 + 3;

  const nameLines = hasText(block.name) ? wrapLines(doc, block.name, width, FONT.issuer) : [];
  const nameEntries = [];
  for (const line of nameLines) {
    nameEntries.push({ text: line, baseline: offset + 10.5 });
    offset += 14;
  }

  const detailEntries = [];
  for (const detail of block.lines) {
    if (!hasText(detail)) continue;
    const lines = wrapLines(doc, detail, width, FONT.small);
    for (const line of lines) {
      detailEntries.push({ text: line, baseline: offset + 8.5 });
      offset += 12;
    }
  }
  return { labelY, nameEntries, detailEntries, height: offset };
}

function drawParties(ctx, quote, english, text) {
  const doc = ctx.doc;
  const gap = 32;
  const colW = (CONTENT_W - gap) / 2;
  const blocks = [
    {
      label: text.from,
      name: quote.issuerName,
      lines: [
        quote.issuerLegalName,
        quote.issuerDocument,
        joinLines(quote.issuerAddress, quote.issuerCity),
        joinInline(quote.issuerEmail, quote.issuerPhone),
        quote.issuerWebsite,
      ],
    },
    {
      label: text.to,
      name: quote.clientName,
      lines: [
        quote.clientContactName,
        quote.clientDocument,
        quote.clientAddress,
        quote.clientCity,
        joinInline(quote.clientEmail, quote.clientPhone),
      ],
    },
  ];
  const startY = ctx.y;
  const layouts = blocks.map((block) => partyLayout(ctx, block, colW));
  let bottom = startY;

  blocks.forEach((block, index) => {
    const layout = layouts[index];
    const x = MARGIN + index * (colW + gap);
    drawText(doc, block.label, x, startY + layout.labelY, FONT.label);
    for (const entry of layout.nameEntries) {
      drawText(doc, entry.text, x, startY + entry.baseline, FONT.issuer);
    }
    for (const entry of layout.detailEntries) {
      drawText(doc, entry.text, x, startY + entry.baseline, FONT.small);
    }
    bottom = Math.max(bottom, startY + layout.height);
  });

  ctx.y = bottom + 18;
}

function drawTableHeader(ctx, text) {
  const doc = ctx.doc;
  const top = ctx.y;
  doc.setFillColor(...TABLE_HEAD_BG);
  doc.rect(MARGIN, top, CONTENT_W, TABLE_HEADER_H, 'F');
  doc.setDrawColor(...INK);
  doc.setLineWidth(0.75);
  doc.line(MARGIN, top, PAGE_W - MARGIN, top);
  doc.line(MARGIN, top + TABLE_HEADER_H, PAGE_W - MARGIN, top + TABLE_HEADER_H);

  const baseline = top + 6 + 7.5;
  const headings = [
    { text: text.itemDesc, align: 'left' },
    { text: text.qty, align: 'right' },
    { text: text.unit, align: 'center' },
    { text: text.unitPrice, align: 'right' },
    { text: text.subtotal, align: 'right' },
  ];
  headings.forEach((heading, index) => {
    const column = COLUMNS[index];
    const x =
      heading.align === 'right'
        ? column.x + column.width - 4
        : heading.align === 'center'
          ? column.x + column.width / 2
          : column.x + 4;
    drawText(doc, heading.text, x, baseline, FONT.label, heading.align);
  });
  ctx.y = top + TABLE_HEADER_H;
}

function buildItemRow(doc, item, english, text) {
  const descEntries = [];
  let offset = 0;
  const descX = COLUMNS[0].x + 4;
  const descWidth = COLUMNS[0].width - 12;
  const title = hasText(item.title) ? String(item.title) : '';
  for (const line of wrapLines(doc, title, descWidth, FONT.bodyBold)) {
    descEntries.push({
      x: descX,
      align: 'left',
      text: line,
      offset,
      height: 12,
      ascent: 9.2,
      font: FONT.bodyBold,
    });
    offset += 12;
  }
  if (hasText(item.description)) {
    offset += 2;
    for (const line of wrapLines(doc, item.description, descWidth, FONT.small)) {
      descEntries.push({
        x: descX,
        align: 'left',
        text: line,
        offset,
        height: 11,
        ascent: 8.5,
        font: FONT.small,
      });
      offset += 11;
    }
  }
  const descHeight = offset;

  const values = [
    { text: formatPdfQuantity(item.quantity, english), align: 'right', font: FONT.body },
    { text: hasText(item.unit) ? String(item.unit) : '—', align: 'center', font: FONT.body },
    { text: formatPdfMoney(item.unitPrice, english), align: 'right', font: FONT.body },
    { text: formatPdfMoney(item.lineTotal, english), align: 'right', font: FONT.bodyBold },
  ];
  const valueEntries = [];
  let valueHeight = 0;
  values.forEach((value, valueIndex) => {
    const column = COLUMNS[valueIndex + 1];
    const innerWidth = column.width - 8;
    const x =
      value.align === 'right'
        ? column.x + column.width - 4
        : value.align === 'center'
          ? column.x + column.width / 2
          : column.x + 4;
    let cellOffset = 0;
    for (const line of wrapLines(doc, value.text, innerWidth, value.font)) {
      valueEntries.push({
        x,
        align: value.align,
        text: line,
        offset: cellOffset,
        height: 12,
        ascent: 9.2,
        font: value.font,
      });
      cellOffset += 12;
    }
    valueHeight = Math.max(valueHeight, cellOffset);
  });

  const contentHeight = Math.max(descHeight, valueHeight);
  return { descEntries, valueEntries, contentHeight, height: contentHeight + 16 };
}

function drawEntry(doc, entry, rowTop, baseOffset) {
  const baseline = rowTop + 8 + (entry.offset - baseOffset) + entry.ascent;
  drawText(doc, entry.text, entry.x, baseline, entry.font, entry.align);
}

function drawRowBottom(doc, y) {
  doc.setDrawColor(...RULE);
  doc.setLineWidth(0.5);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
}

function drawNormalRow(ctx, row) {
  const doc = ctx.doc;
  const top = ctx.y;
  for (const entry of row.descEntries) drawEntry(doc, entry, top, 0);
  for (const entry of row.valueEntries) drawEntry(doc, entry, top, 0);
  const bottom = top + row.height;
  drawRowBottom(doc, bottom);
  ctx.y = bottom;
}

function maxValueBottom(row) {
  return row.valueEntries.reduce((max, entry) => Math.max(max, entry.offset + entry.height), 0);
}

function drawTallRow(ctx, row, text) {
  const doc = ctx.doc;
  const fullContentMax = CONTENT_BOTTOM - (MARGIN + TABLE_HEADER_H) - 16;
  if (row.contentHeight <= fullContentMax) {
    addPage(ctx);
    drawTableHeader(ctx, text);
    drawNormalRow(ctx, row);
    return;
  }

  // A single very long row can span pages. Keep the value columns on the
  // first page and continue the description column below repeated headers.
  const neededForValues = Math.max(12, maxValueBottom(row));
  if (CONTENT_BOTTOM - ctx.y - 16 < neededForValues) {
    addPage(ctx);
    drawTableHeader(ctx, text);
  }

  let descIndex = 0;
  let valuesDrawn = false;

  while (descIndex < row.descEntries.length || (!valuesDrawn && row.valueEntries.length)) {
    let maxContent = CONTENT_BOTTOM - ctx.y - 16;
    if (maxContent < 12) {
      addPage(ctx);
      drawTableHeader(ctx, text);
      maxContent = CONTENT_BOTTOM - ctx.y - 16;
    }

    const firstChunk = descIndex === 0;
    const baseOffset = firstChunk ? 0 : row.descEntries[descIndex].offset;
    const chunk = [];
    while (descIndex < row.descEntries.length) {
      const entry = row.descEntries[descIndex];
      const relativeBottom = entry.offset + entry.height - baseOffset;
      if (chunk.length > 0 && relativeBottom > maxContent) break;
      chunk.push(entry);
      descIndex += 1;
    }

    let includeValues = false;
    if (!valuesDrawn && row.valueEntries.length && firstChunk) {
      includeValues = maxValueBottom(row) <= maxContent;
    }

    if (!chunk.length && !includeValues) {
      addPage(ctx);
      drawTableHeader(ctx, text);
      continue;
    }

    let relativeBottom = 0;
    for (const entry of chunk) {
      drawEntry(doc, entry, ctx.y, baseOffset);
      relativeBottom = Math.max(relativeBottom, entry.offset + entry.height - baseOffset);
    }
    if (includeValues) {
      for (const entry of row.valueEntries) drawEntry(doc, entry, ctx.y, 0);
      valuesDrawn = true;
      relativeBottom = Math.max(relativeBottom, maxValueBottom(row));
    }

    const bottom = ctx.y + 8 + relativeBottom + 8;
    drawRowBottom(doc, bottom);
    ctx.y = bottom;

    const more = descIndex < row.descEntries.length || (!valuesDrawn && row.valueEntries.length);
    if (more) {
      addPage(ctx);
      drawTableHeader(ctx, text);
    }
  }
}

function drawItemsTable(ctx, quote, english, text) {
  const doc = ctx.doc;
  const items = Array.isArray(quote.items) ? quote.items : [];

  if (ctx.y + TABLE_HEADER_H + 28 > CONTENT_BOTTOM) {
    addPage(ctx);
  }
  drawTableHeader(ctx, text);

  if (items.length === 0) {
    const top = ctx.y;
    const rowHeight = 28;
    drawText(doc, text.noItems, MARGIN + 4, top + 18, FONT.small);
    drawRowBottom(doc, top + rowHeight);
    ctx.y = top + rowHeight;
  }

  for (const item of items) {
    const row = buildItemRow(doc, item, english, text);
    if (ctx.y + row.height > CONTENT_BOTTOM) {
      if (row.contentHeight <= CONTENT_BOTTOM - (MARGIN + TABLE_HEADER_H) - 16) {
        addPage(ctx);
        drawTableHeader(ctx, text);
        drawNormalRow(ctx, row);
      } else {
        drawTallRow(ctx, row, text);
      }
    } else {
      drawNormalRow(ctx, row);
    }
  }
  ctx.y += 14;
}

function drawTotals(ctx, quote, english, text) {
  const doc = ctx.doc;
  const hasDiscount =
    quote.discountType && quote.discountType !== 'NONE' && Number(quote.discountAmount) > 0;
  const rows = [{ label: 'Subtotal', value: formatPdfMoney(quote.subtotal, english) }];
  if (hasDiscount) {
    const discountLabel =
      quote.discountType === 'PERCENT'
        ? text.discountPercent(formatPdfPercent(quote.discountValue, english))
        : text.discount;
    rows.push({
      label: discountLabel,
      value: `- ${formatPdfMoney(quote.discountAmount, english)}`,
    });
  }
  rows.push({ label: text.total, value: formatPdfMoney(quote.total, english), grand: true });

  const normalH = 17.2;
  const grandH = 27;
  const blockH = rows.reduce((sum, row) => sum + (row.grand ? grandH : normalH), 0);
  if (ctx.y + blockH > CONTENT_BOTTOM) {
    addPage(ctx);
  }

  const blockX = MARGIN + (CONTENT_W * 1.6) / 3;
  const blockW = (CONTENT_W * 1.4) / 3;
  let top = ctx.y;

  for (const row of rows) {
    if (row.grand) {
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.9);
      doc.line(blockX, top, blockX + blockW, top);
      drawText(doc, row.label, blockX, top + 19.25, FONT.label, 'left');
      drawText(doc, row.value, blockX + blockW, top + 23, FONT.total, 'right');
      top += grandH;
    } else {
      drawText(doc, row.label, blockX, top + 12.5, FONT.small, 'left');
      drawText(doc, row.value, blockX + blockW, top + 13.2, FONT.body, 'right');
      top += normalH;
    }
  }
  ctx.y = top + 20;
}

function drawSection(ctx, heading, content, text) {
  void text;
  const doc = ctx.doc;
  if (ctx.y + 10 + 13.5 > CONTENT_BOTTOM) {
    addPage(ctx);
  }
  drawText(doc, heading, MARGIN, ctx.y + 7.5, FONT.label);
  ctx.y += 10 + 3;

  const lines = wrapLines(doc, content, CONTENT_W, FONT.body);
  for (const line of lines) {
    if (ctx.y + 13.5 > CONTENT_BOTTOM) {
      addPage(ctx);
    }
    if (line !== '') {
      drawText(doc, line, MARGIN, ctx.y + 9.2, FONT.body);
    }
    ctx.y += 13.5;
  }
  ctx.y += 10;
}

function drawConditions(ctx, quote, english, text) {
  const hasPayment = hasText(quote.paymentTerms);
  const hasConditions = hasText(quote.conditions);
  const hasNotes = hasText(quote.notes);
  if (!hasPayment && !hasConditions && !hasNotes) return;

  if (ctx.y + 12 + 23.5 > CONTENT_BOTTOM) {
    addPage(ctx);
  }
  addDivider(ctx, 12);

  if (hasPayment) drawSection(ctx, text.paymentTerms, quote.paymentTerms, text);
  if (hasConditions) drawSection(ctx, text.generalTerms, quote.conditions, text);
  if (hasNotes) drawSection(ctx, text.notes, quote.notes, text);
}

function truncateToWidth(doc, value, maxWidth, font) {
  setFont(doc, font);
  if (doc.getTextWidth(value) <= maxWidth) return value;
  let text = value;
  while (text.length > 1 && doc.getTextWidth(`${text}...`) > maxWidth) {
    text = text.slice(0, -1);
  }
  return `${text}...`;
}

function drawFooters(ctx, quote, footerNote, english, text) {
  const doc = ctx.doc;
  const totalPages = doc.getNumberOfPages();
  const footerText = hasText(footerNote) ? String(footerNote) : nonNull(quote.code);

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.5);
    doc.line(MARGIN, FOOTER_RULE_Y, PAGE_W - MARGIN, FOOTER_RULE_Y);

    const pageText = text.page(page, totalPages);
    setFont(doc, FONT.label);
    const pageWidth = doc.getTextWidth(pageText);
    const leftValue = truncateToWidth(
      doc,
      footerText,
      CONTENT_W - pageWidth - 16,
      FONT.label,
    );
    drawText(doc, leftValue, MARGIN, FOOTER_TEXT_Y, FONT.label, 'left');
    drawText(doc, pageText, PAGE_W - MARGIN, FOOTER_TEXT_Y, FONT.label, 'right');
  }
}

/**
 * Build the A4 quote document with vector text using jsPDF. Nothing leaves the
 * browser and no server-side renderer or HTML rasterization is involved.
 */
export function generateQuotePdf(
  quote,
  { footerNote = '', logoPng = null, english = false, compress = true } = {},
) {
  const doc = new jsPDF({
    unit: 'pt',
    format: 'a4',
    orientation: 'portrait',
    compress,
  });
  doc.setProperties({
    title: [quote.code, quote.title].filter(hasText).join(' — ') || 'Budget',
    subject: english ? 'Quote' : 'Orçamento',
    author: quote.issuerName || 'Budget',
    creator: 'Budget',
  });

  const text = labels(english);
  const ctx = { doc, y: MARGIN };
  paintBackground(doc);

  drawHeader(ctx, quote, logoPng, english, text);
  drawParties(ctx, quote, english, text);
  drawItemsTable(ctx, quote, english, text);
  drawTotals(ctx, quote, english, text);
  drawConditions(ctx, quote, english, text);
  drawFooters(ctx, quote, footerNote, english, text);

  return doc;
}

export function quotePdfFilename(quote, english = false) {
  const code = String(quote?.code || 'orcamento')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-');
  return `${english ? 'quote-' : 'orcamento-'}${code}.pdf`;
}

export async function downloadQuotePdf(quote, options = {}) {
  const doc = generateQuotePdf(quote, options);
  const filename = quotePdfFilename(quote, Boolean(options.english));
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { filename, blob };
}
