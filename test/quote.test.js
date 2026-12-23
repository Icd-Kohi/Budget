import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareQuotePreview, duplicateDraft, validateQuoteForm } from '../src/lib/quote.js';
import { todayISO, addDaysISO } from '../src/lib/format.js';
const source = {
  id: 3,
  version: 2,
  code: 'A',
  title: 'Edição',
  status: 'ENVIADA',
  issueDate: '2024-01-01',
  validUntil: '2024-01-12',
  clientName: 'Lívia',
  items: [{ id: 5, key: 'k', unit: 'h', quantity: '0,5', unitPrice: '2,01', title: 'Arte' }],
  discountType: 'PERCENT',
  discountValue: '50',
  paymentTerms: 'À vista',
};
test('Cópia sem IDs preserva os dados e renova a validade', () => {
  const copy = duplicateDraft(source, { defaultValidityDays: 23 });
  assert.equal(copy.status, 'RASCUNHO');
  assert.equal(copy.issueDate, todayISO());
  assert.equal(copy.validUntil, addDaysISO(todayISO(), 23));
  assert.deepEqual([copy.id, copy.code, copy.version, copy.items[0].id], Array(4).fill(undefined));
  assert.equal(copy.paymentTerms, source.paymentTerms);
  copy.items[0].title = 'Outro';
  assert.equal(source.items[0].title, 'Arte');
  assert.equal(source.status, 'ENVIADA');
});
test('Arredondamento por item e desconto, HALF_UP', () => {
  const q = prepareQuotePreview(source, {});
  assert.deepEqual([q.subtotal, q.discountAmount, q.total], [1.01, 0.51, 0.5]);
  const withQty = prepareQuotePreview(
    { ...source, items: [{ quantity: '1,0005', unitPrice: '10,075' }], discountType: 'NONE' },
    {},
  );
  assert.equal(withQty.total, 10.09);
});
test('Validação de datas e descontos', () => {
  assert.deepEqual(validateQuoteForm(source), {});
  assert(validateQuoteForm({ ...source, validUntil: '2023-12-30' }).validUntil);
  assert(validateQuoteForm({ ...source, discountValue: 101 }).discountValue);
  assert(validateQuoteForm({ ...source, discountType: 'FIXED', discountValue: 1.02 }).discountValue);
  assert.deepEqual(validateQuoteForm({ ...source, discountType: 'FIXED', discountValue: 1.01 }), {});
});
