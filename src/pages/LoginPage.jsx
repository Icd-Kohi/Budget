import { t } from '../lib/i18n.js';
import { useState } from 'react';
import Field from '../components/Field.jsx';
import PublicNav from '../components/PublicNav.jsx';
import { isValidEmail } from '../lib/format.js';

function validateLogin(email, password) {
  const errors = {};
  const trimmedEmail = email.trim();

  if (!trimmedEmail) {
    errors.email = 'Informe o e-mail.';
  } else if (!isValidEmail(trimmedEmail)) {
    errors.email = 'Informe um e-mail válido.';
  }

  if (!password) {
    errors.password = 'Informe a senha.';
  } else if (password.length < 8) {
    errors.password = 'A senha deve ter pelo menos 8 caracteres.';
  }

  return errors;
}

export default function LoginPage({ onLogin, onHome }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});

  const handleSubmit = (event) => {
    event.preventDefault();
    const validation = validateLogin(email, password);
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      return;
    }
    onLogin(email.trim());
  };

  return (
    <div className="login-page">
      <PublicNav context="login" onHome={onHome} />

      <main className="login-main">
        <section className="login-card" aria-labelledby="login-title">
          <p className="eyebrow">{t('Acesso ao estúdio')}</p>
          <h1 id="login-title">{t('Entrar')}</h1>
          <p className="login-intro">
            {t('Use qualquer e-mail válido e uma senha de teste com pelo menos 8 caracteres.')}
          </p>

          <form className="login-form" onSubmit={handleSubmit} noValidate>
            <Field label={t('E-mail')} htmlFor="login-email" error={errors.email}>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (errors.email) {
                    setErrors((previous) => ({ ...previous, email: undefined }));
                  }
                }}
                autoComplete="email"
                maxLength={180}
                placeholder={t('voce@estudio.com.br')}
                aria-invalid={errors.email ? 'true' : undefined}
                autoFocus
              />
            </Field>

            <Field label={t('Senha')} htmlFor="login-password" error={errors.password}>
              <input
                id="login-password"
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errors.password) {
                    setErrors((previous) => ({ ...previous, password: undefined }));
                  }
                }}
                autoComplete="off"
                maxLength={120}
                aria-invalid={errors.password ? 'true' : undefined}
              />
            </Field>

            <button type="submit" className="button button-primary login-submit">
              {t('Entrar')}
            </button>
          </form>

          <p className="login-note">
            {t(
              'Acesso local. Os dados ficam somente neste navegador e não são sincronizados entre dispositivos. A senha não é salva nem enviada.',
            )}
          </p>
        </section>
      </main>
    </div>
  );
}
