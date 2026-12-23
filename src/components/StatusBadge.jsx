import { statusLabel } from '../lib/format.js';

export default function StatusBadge({ status }) {
  const key = String(status || 'RASCUNHO').toLowerCase();
  return (
    <span className={`status-badge status-${key}`}>
      <span className="status-dot" aria-hidden="true" />
      {statusLabel(status)}
    </span>
  );
}
