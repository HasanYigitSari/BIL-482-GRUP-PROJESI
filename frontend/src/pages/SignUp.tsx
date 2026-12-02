import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';

import { errorMessage, passkeysAvailable, signup } from '../lib/auth';
import { useLocale } from '../lib/i18n';

export default function SignUp() {
  const [username, setUsername] = useState('');
  const [registered, setRegistered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const supported = passkeysAvailable();
  const { locale } = useLocale();
  const isTr = locale === 'tr';

  const trimmed = username.trim();
  const validLength = trimmed.length >= 3 && trimmed.length <= 30;
  const validChars = /^[a-zA-Z0-9_]+$/.test(trimmed);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await signup(username);
      setRegistered(true);
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  if (registered) return (
    <div className="enrollment-layout"><section className="panel auth-panel" role="status">
      <h1>{isTr ? 'Geçiş anahtarınız kaydedildi' : 'Passkey registered'}</h1>
      <p>{isTr ? `${trimmed} hesabını yöneticiniz etkinleştirdiğinde giriş yapabilirsiniz.` :
        `You can sign in once your administrator activates the account ${trimmed}.`}</p>
      <Link to="/signin">{isTr ? 'Giriş sayfasına git' : 'Go to sign in'}</Link>
    </section></div>
  );

  return (
    <div className="enrollment-layout">
      <section className="panel auth-panel" aria-labelledby="signup-title">
        <h1 id="signup-title">{isTr ? 'Geçiş anahtarı kaydet' : 'Register a passkey'}</h1>
        <p className="intro">{isTr ? 'Kullanıcı adınızı girin ve cihazınızdaki geçiş anahtarı isteğini onaylayın.' : 'Enter your username, then register a passkey on this device.'}</p>

        <form onSubmit={submit} aria-busy={busy}>
          <label htmlFor="username">
            {isTr ? 'Kullanıcı Adı (Username)' : 'Username'}
          </label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username webauthn"
            autoCapitalize="none"
            spellCheck={false}
            minLength={3}
            maxLength={30}
            pattern="[a-zA-Z0-9_]{3,30}"
            placeholder={isTr ? 'ornek_kullanici' : 'your_name'}
            aria-describedby="username-hint"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={busy}
            required
          />
          <div id="username-hint" className="field-hint">
            <span>
              {isTr
                ? '3–30 karakter: yalnızca ASCII harf, rakam veya alt çizgi (_). Veritabanında küçük harf olarak saklanır.'
                : '3–30 letters, numbers, or underscores. Automatically normalized and stored in lowercase.'}
            </span>
            {trimmed.length > 0 && (
              <div className="validation-chips" aria-hidden="true">
                <span className={`chip ${validLength ? 'chip-ok' : 'chip-warn'}`}>
                  {validLength ? '✓' : '•'} {isTr ? '3–30 karakter' : '3–30 chars'} ({trimmed.length}/30)
                </span>
                <span className={`chip ${validChars ? 'chip-ok' : 'chip-warn'}`}>
                  {validChars ? '✓' : '•'} {isTr ? 'Harf / rakam / _' : 'Alphanumeric / _'}
                </span>
                <span className="chip chip-neutral">
                  → {trimmed.toLowerCase()}
                </span>
              </div>
            )}
          </div>

          {!supported && (
            <p className="error" role="alert">
              {isTr
                ? 'Bu ortamda Passkey desteği kullanılamıyor. Lütfen güncel bir tarayıcıda http://localhost:5173 adresini açın.'
                : 'Passkeys aren’t available here. Open localhost in an up-to-date browser with a passkey provider or security key.'}
            </p>
          )}
          {error && <p className="error" role="alert">{error}</p>}

          <button className="button primary" type="submit" disabled={busy || !supported}>
            {busy ? (
              <>
                <span className="spinner" aria-hidden="true" />
                {isTr ? 'Cihazınızdaki istemi onaylayın…' : 'Follow your device’s prompt…'}
              </>
            ) : (
              <>
                {isTr ? 'Hesap Oluştur ve Passkey Kaydet (Create account)' : 'Create account'}
                <span aria-hidden="true">↗</span>
              </>
            )}
          </button>

          <p className="status-text" role="status">
            {busy
              ? (isTr ? 'Passkey oluşturulurken lütfen bu sayfayı açık tutun.' : 'Keep this page open while you create your passkey.')
              : (isTr ? 'Cihazınız bir sonraki adımda biyometrik veya PIN onayı isteyecektir.' : 'Your device will guide you through the next step.')}
          </p>
        </form>

        <div className="panel-bottom">
          {isTr ? 'Zaten bir hesabınız var mı?' : 'Already have an account?'}{' '}
          <Link to="/signin">{isTr ? 'Oturum Açın (Sign in)' : 'Sign in'}</Link>
        </div>
      </section>
    </div>
  );
}
