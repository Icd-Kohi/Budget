import { language, t } from './i18n.js';

const formats = Object.fromEntries(
  ['en', 'pt-BR'].map((locale) => [
    locale,
    {
      money: new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: 'BRL',
      }),
      quantity: new Intl.NumberFormat(locale, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 3,
      }),
    },
  ]),
);

export const STATUS_OPTIONS = [
  { value: 'RASCUNHO', label: 'Rascunho' },
  { value: 'ENVIADA', label: 'Enviada' },
  { value: 'APROVADA', label: 'Aprovada' },
  { value: 'RECUSADA', label: 'Recusada' },
  { value: 'EXPIRADA', label: 'Expirada' },
];

export const DISCOUNT_OPTIONS = [
  { value: 'NONE', label: 'Sem desconto' },
  { value: 'PERCENT', label: 'Percentual (%)' },
  { value: 'FIXED', label: 'Valor fixo (R$)' },
];

const STATUS_LABELS = Object.fromEntries(STATUS_OPTIONS.map((option) => [option.value, option.label]));

export function statusLabel(status) {
  return t(STATUS_LABELS[status] || status || 'Rascunho');
}

export function formatMoney(value) {
  const number = Number(value);
  return formats[language].money.format(Number.isFinite(number) ? number : 0);
}

export function formatQuantity(value) {
  const number = Number(value);
  return formats[language].quantity.format(Number.isFinite(number) ? number : 0);
}

export function formatDate(isoDate) {
  if (!isoDate) {
    return '—';
  }
  const [year, month, day] = String(isoDate).split('-');
  if (!year || !month || !day) {
    return isoDate;
  }
  return language === 'en' ? `${month}/${day}/${year}` : `${day}/${month}/${year}`;
}

export function parseDecimal(value) {
  if (typeof value === 'number') {
    return value;
  }
  let raw = String(value ?? '')
    .trim()
    .replace(/R\$\s?/gi, '')
    .replace(/\s/g, '');
  if (!raw) {
    return NaN;
  }
  if (/^-?\d{1,3}(,\d{3})+\.\d+$/.test(raw)) {
    raw = raw.replace(/,/g, '');
  } else if (raw.includes(',')) {
    raw = raw.replace(/\./g, '').replace(',', '.');
  } else if ((raw.match(/\./g) || []).length > 1) {
    raw = raw.replace(/\./g, '');
  }
  return /^-?(?:\d+\.?\d*|\.\d+)$/.test(raw) ? Number(raw) : NaN;
}

export function formatDecimalInput(value) {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return '';
  }
  return language === 'en' ? String(number) : String(number).replace('.', ',');
}

export function todayISO() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysISO(isoDate, days) {
  if (!isoDate) {
    return '';
  }
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) {
    return isoDate;
  }
  const date = new Date(Date.UTC(year, month - 1, day + Number(days || 0)));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidEmail(value) {
  if (!value) {
    return true;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
}

// Use the same decimal representation sent in JSON, then round in integer units.
export function scaled(value, places = 2) {
  if (!Number.isFinite(value)) return 0n;
  const [base, exp = 0] = Math.abs(value).toString().split('e');
  const [whole, fraction = ''] = base.split('.');
  const shift = places + Number(exp) - fraction.length;
  const digits = BigInt(whole + fraction),
    factor = 10n ** BigInt(Math.abs(shift));
  const n = shift >= 0 ? digits * factor : (digits + factor / 2n) / factor;
  return value < 0 ? -n : n;
}
export const roundMoney = (value) => Number(scaled(Number(value))) / 100;
export const roundQuantity = (value) => Number(scaled(Number(value), 3)) / 1000;

export function blankToNull(value) {
  const trimmed = String(value ?? '').trim();
  return trimmed === '' ? null : trimmed;
}
