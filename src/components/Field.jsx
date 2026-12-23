import { t } from '../lib/i18n.js';
import { cloneElement } from 'react';
export default function Field({ label, htmlFor, children, error, hint, className = '' }) {
  const description = error || hint ? `${htmlFor}-description` : undefined;
  return (
    <div className={`field ${className}`}>
      {label && (
        <label className="field-label" htmlFor={htmlFor}>
          {label}
        </label>
      )}
      {cloneElement(children, {
        'aria-describedby': description,
        'aria-invalid': error ? true : undefined,
      })}
      {error ? (
        <span id={description} className="field-error" role="alert">
          {t(error)}
        </span>
      ) : hint ? (
        <span id={description} className="field-hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
