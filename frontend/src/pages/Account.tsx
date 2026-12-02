import { useState } from 'react';

import { ApiError } from '../lib/api';
import { errorMessage, signout, type User } from '../lib/auth';
import { useLocale } from '../lib/i18n';
import StaffInventory from '../components/StaffInventory';
import StaffAdmin from '../components/StaffAdmin';
import Inventory from '../components/Inventory';

export default function Account({ user, onSignedOut }: { user: User; onSignedOut: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { locale } = useLocale();
  const isTr = locale === 'tr';

  async function leave() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await signout();
      onSignedOut();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onSignedOut();
      else setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dashboard-container" aria-labelledby="account-title">
      <section className="panel account-header-panel">
        <div className="account-header-top">
          <div className="account-welcome">
            <p className="eyebrow">
              <span className="small-dot" />
              {isTr ? 'OTURUM AKTİF · YOU’RE SIGNED IN' : 'ACTIVE SESSION · YOU’RE SIGNED IN'}
            </p>
            <h1 id="account-title">
              {isTr ? `Merhaba, ${user.username}` : `Hello, ${user.username}`}
              <span className="muted-heading">.</span>
            </h1>

          </div>

          <div className="account-session-card">
            <div className="account-details">
              <div className="avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
              <div className="account-meta">
                <span className="detail-label">{isTr ? 'KULLANICI ADI · YOUR USERNAME' : 'YOUR USERNAME'}</span>
                <strong>{user.username}</strong>
                <span className="account-submeta">
                  {isTr ? `Hesap ID #${user.id} · 24 Saatlik Korumalı Oturum` : `Account ID #${user.id} · 24h Protected Session`}
                </span>
              </div>
              <span className="account-badge">{user.role}</span>
            </div>

            <div className="account-session-footer">
              <p className="account-note">
                {isTr
                  ? 'Sayfayı yenileyebilir veya daha sonra geri dönebilirsiniz. Oturumunuz sona erdiğinde Passkey ile tekrar giriş yapabilirsiniz.'
                  : 'You can refresh or come back later. When your session ends, use your passkey to sign in again.'}
              </p>
              <button className="button secondary signout-btn" onClick={() => { void leave(); }} disabled={busy}>
                {busy
                  ? (isTr ? 'Çıkış yapılıyor… (Signing out…)' : 'Signing out…')
                  : (isTr ? 'Oturumu Kapat (Sign out)' : 'Sign out')}
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <StaffInventory key={`${user.id}-${user.role}`} role={user.role} userId={user.id} />
      {user.role === 'administrator' && <StaffAdmin userId={user.id} />}
      {user.role !== 'viewer' && <details className="legacy-demo">
        <summary>{isTr ? 'PA2 demo siparişleri' : 'PA2 demo orders'}</summary>
        <Inventory key={user.id} userId={user.id} administrator={user.role === 'administrator'} />
      </details>}
    </div>
  );
}
