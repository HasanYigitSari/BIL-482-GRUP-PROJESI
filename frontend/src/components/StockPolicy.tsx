import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { useLocale } from '../lib/i18n';
import { inventoryError } from '../lib/inventory';

type Settings = {
  strategy: 'fixed' | 'adaptive'; provider_key: 'mock' | 'voucher';
  min_stock: number; target_stock: number; max_stock: number;
};
type Snapshot = {
  policy: Settings; assignments_hour: number; assignments_day: number; resized_at: string | null;
};

export default function StockPolicy({ productId }: { productId: number }) {
  const tr = useLocale().locale === 'tr';
  const url = `products/${productId}/policy/`;
  const [open, setOpen] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open || editing) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const data = await api<Snapshot>(url, undefined, controller.signal);
        if (!controller.signal.aborted) { setSnapshot(data); setError(''); }
      } catch (cause) {
        if (!controller.signal.aborted) setError(inventoryError(cause));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 4000);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [url, open, editing]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError('');
    try {
      setSnapshot(await api<Snapshot>(url, {
        expected_policy: snapshot!.policy,
        strategy: fields.get('strategy'), provider_key: fields.get('provider_key'),
        min_stock: Number(fields.get('min_stock')), target_stock: Number(fields.get('target_stock')),
        max_stock: Number(fields.get('max_stock')),
      }));
      setSaved(true); setEditing(false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === 'policy_conflict') {
        setSnapshot(undefined); setConflict(true); setEditing(false);
      } else setError(inventoryError(cause));
    }
    finally { setBusy(false); }
  }

  const policy = snapshot?.policy;
  const strategies = { fixed: tr ? 'Sabit' : 'Fixed', adaptive: tr ? 'Talebe göre' : 'Demand-adaptive' };
  const suppliers = { mock: tr ? 'Bağlantı' : 'Link', voucher: tr ? 'Kupon' : 'Voucher' };
  const limits = { min_stock: tr ? 'Alt sınır' : 'Minimum', target_stock: tr ? 'Hedef' : 'Target', max_stock: tr ? 'Üst sınır' : 'Maximum' };
  const keys = ['min_stock', 'target_stock', 'max_stock'] as const;
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{tr ? 'Stok yenileme politikası' : 'Replenishment policy'}</summary>
    {error && <p className="error" role="alert">{error}</p>}
    {conflict && <p className="error" role="alert">{tr
      ? 'Politika değişti. Düzenlemeniz kaydedilmedi. Güncel ayarları inceleyip yeniden deneyin.'
      : 'The policy changed. Your edit was not saved. Review the current settings and try again.'}</p>}
    {saved && <p role="status">{tr ? 'Politika kaydedildi.' : 'Policy saved.'}</p>}
    {!policy && !error && <p>{tr ? 'Yükleniyor…' : 'Loading…'}</p>}
    {policy && snapshot && <>
      <p>{strategies[policy.strategy]} · {suppliers[policy.provider_key]} · {limits.target_stock} {policy.target_stock}
        {' '}({policy.min_stock}–{policy.max_stock})</p>
      <p>{tr ? 'Müşteriye atamalar' : 'Customer assignments'} · {tr ? 'Son saat' : 'Past hour'} {snapshot.assignments_hour}
        {' · '}{tr ? 'Son 24 saat' : 'Past 24 hours'} {snapshot.assignments_day}</p>
      {snapshot.resized_at && <p>{tr ? 'Son otomatik değişiklik' : 'Last automatic change'} · {new Date(snapshot.resized_at).toLocaleString()}</p>}
      {!editing ? <button className="button secondary compact" onClick={() => { setEditing(true); setSaved(false); setConflict(false); }}>
        {tr ? 'Politikayı düzenle' : 'Edit policy'}
      </button> : <form onSubmit={save}>
        <fieldset disabled={busy}>
          <label>{tr ? 'Strateji' : 'Strategy'}
            <select aria-label={tr ? 'Strateji' : 'Strategy'} name="strategy" defaultValue={policy.strategy}>
              {Object.entries(strategies).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>{tr ? 'Yeni görevler için tedarikçi' : 'Supplier for new jobs'}
            <select aria-label={tr ? 'Tedarikçi' : 'Supplier'} name="provider_key" defaultValue={policy.provider_key}>
              {Object.entries(suppliers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <div className="policy-limits">{keys.map(key => <label key={key}>{limits[key]}
            <input name={key} defaultValue={policy[key]} required type="number" min="0" max="2147483647" step="1" />
          </label>)}</div>
          <small>{tr
            ? 'Talebe göre yenilemede alt sınır en az 1 olmalıdır. Son saatte 10’dan fazla atama yapıldıysa ve stok hedefin %20’sinin altındaysa hedef saatte en fazla bir kez ikiye katlanır. 48 saat atama olmazsa hedef yarıya iner. Mevcut kayıtlar korunur.'
            : 'Adaptive requires a minimum of 1 or more. Above 10 assignments in the past hour and below 20% stock, the target doubles at most once an hour. It halves after 48 idle hours. Existing records stay intact.'}</small>
          <div className="inventory-actions">
            <button className="button primary compact">{tr ? 'Politikayı kaydet' : 'Save policy'}</button>
            <button className="button secondary compact" type="button" onClick={() => { setEditing(false); setError(''); }}>
              {tr ? 'Vazgeç' : 'Cancel'}
            </button>
          </div>
        </fieldset>
      </form>}
    </>}
  </details>;
}
