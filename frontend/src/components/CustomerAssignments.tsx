import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from '../lib/api';
import { useLocale } from '../lib/i18n';
import { inventoryError, type Product, type Submission } from '../lib/inventory';

type Customer = { id: number; email: string };
type Assignment = {
  id: number; item_id: number; customer_id: number; product_name: string; staff_username: string; assigned_at: string;
};
type AssignmentPage = { results: Assignment[]; previous: string | null; next: string | null };
type Request = Submission & { customer_id: number };

function pendingRequest(key: string): Request | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (saved && Number.isSafeInteger(saved.customer_id) && Number.isSafeInteger(saved.product_id)
      && typeof saved.request_id === 'string' && saved.request_id.length === 36) return saved;
  } catch { /* Storage availability is checked before submission. */ }
  return null;
}

export default function CustomerAssignments({ userId, product, refreshStock }: {
  userId: number; product?: Product; refreshStock: () => void;
}) {
  const tr = useLocale().locale === 'tr';
  const key = `inventory-manager:assignment-request:${userId}`;
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(0);
  const [pending, setPending] = useState(() => pendingRequest(key));
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [historyRevision, setHistoryRevision] = useState(0);
  const customer = customers.find(c => c.id === customerId);

  useEffect(() => {
    const controller = new AbortController();
    api<{ customers: Customer[] }>('customers/', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) { setCustomers(data.customers); setLoadError(''); } })
      .catch(cause => { if (!controller.signal.aborted) setLoadError(inventoryError(cause)); });
    return () => controller.abort();
  }, [revision]);

  async function assign() {
    if (submitting.current || (!pending && (!customer || !product))) return;
    const request = pending ?? { product_id: product!.id, customer_id: customer!.id, request_id: crypto.randomUUID() };
    submitting.current = true;
    setBusy(true); setNotice(''); setError('');
    try {
      try { sessionStorage.setItem(key, JSON.stringify(request)); }
      catch { throw new ApiError(0, 'storage_unavailable', tr ? 'Atama için tarayıcı oturum depolamasına izin verin.' : 'Allow session storage before assigning an item.'); }
      setPending(request);
      const result = await api<Assignment>('assignments/', request);
      sessionStorage.removeItem(key);
      setPending(null);
      setNotice(tr ? `Atama #${result.id} kaydedildi. Müşteri #${result.customer_id}.` :
        `Assignment #${result.id} recorded for customer #${result.customer_id}.`);
      setHistoryRevision(v => v + 1);
      refreshStock();
    } catch (cause) {
      if (cause instanceof ApiError && [400, 404, 409].includes(cause.status)) {
        sessionStorage.removeItem(key);
        setPending(null);
      }
      setError(tr && cause instanceof ApiError && cause.code === 'out_of_stock' ? 'Bu ürün için kullanılabilir stok yok.' : inventoryError(cause));
    } finally { submitting.current = false; setBusy(false); }
  }

  return <section className="panel staff-panel">
    <h2>{tr ? 'Müşteriye ürün ata' : 'Assign to customer'}</h2>
    <label>{tr ? 'Müşteri' : 'Customer'}
      <select aria-label={tr ? 'Müşteri' : 'Customer'} value={customerId} onChange={e => setCustomerId(Number(e.target.value))} disabled={busy}>
        <option value={0}>{tr ? 'Müşteri seçin' : 'Select a customer'}</option>
        {customers.map(c => <option key={c.id} value={c.id}>#{c.id}{c.email && ` · ${c.email}`}</option>)}
      </select>
    </label>
    {loadError && <div role="alert">{loadError} <button onClick={() => setRevision(v => v + 1)}>{tr ? 'Tekrar yükle' : 'Reload customers'}</button></div>}
    <CustomerEditor customer={customer} onSave={id => { setCustomerId(id); setRevision(v => v + 1); }} />
    <p>{pending ? (tr ? `Bekleyen istek · Ürün #${pending.product_id}, müşteri #${pending.customer_id}` :
      `Unconfirmed request for product #${pending.product_id}, customer #${pending.customer_id}`) :
      (tr ? `Seçili ürün: ${product?.name ?? '—'}` : `Selected product: ${product?.name ?? '—'}`)}</p>
    <button className="button primary compact" disabled={busy || (!pending && (!product || !customer))} onClick={assign}>
      {pending ? (tr ? 'Aynı atamayı tekrar dene' : 'Retry same assignment') : (tr ? 'Bir ürün ata' : 'Assign one item')}
    </button>
    {notice && <p role="status">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}
    <AssignmentHistory key={historyRevision} />
  </section>;
}

function CustomerEditor({ customer, onSave }: { customer?: Customer; onSave: (id: number) => void }) {
  const tr = useLocale().locale === 'tr';
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState('create');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const edit = mode === 'edit' && customer;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = new FormData(form).get('email');
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api<Customer>(edit ? `customers/${edit.id}/` : 'customers/', { email });
      if (!edit) form.reset();
      onSave(result.id);
      setMessage(tr ? `Müşteri #${result.id} kaydedildi.` : `Customer #${result.id} saved.`);
    } catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }
  return <details><summary>{tr ? 'Müşteri oluştur veya düzenle' : 'Create or edit a customer'}</summary>
    <form onSubmit={save}>
      <select aria-label={tr ? 'Müşteri işlemi' : 'Customer action'} value={edit ? 'edit' : 'create'} disabled={busy}
        onChange={e => { setMode(e.target.value); setMessage(''); }}>
        <option value="create">{tr ? 'Yeni müşteri' : 'New customer'}</option>
        {customer && <option value="edit">{tr ? 'Seçili müşteriyi düzenle' : 'Edit selected customer'}</option>}
      </select>
      <label>{tr ? 'E-posta (isteğe bağlı)' : 'Email (optional)'}
        <input key={edit ? edit.id + edit.email : 'new'} name="email" type="email" maxLength={254} defaultValue={edit ? edit.email : ''} disabled={busy} />
      </label>
      <button className="button secondary compact" disabled={busy}>{tr ? 'Müşteriyi kaydet' : 'Save customer'}</button>
    </form>
    {message && <p role="status">{message}</p>}{error && <p className="error" role="alert">{error}</p>}
  </details>;
}

function AssignmentHistory() {
  const tr = useLocale().locale === 'tr';
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [history, setHistory] = useState<AssignmentPage | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setHistory(null); setError('');
    api<AssignmentPage>(`assignments/?page=${page}`, undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setHistory(result); })
      .catch(cause => { if (!controller.signal.aborted) setError(inventoryError(cause)); });
    return () => controller.abort();
  }, [page, revision]);
  return <>
    <h3>{tr ? 'Atama geçmişi' : 'Assignment history'}</h3>
    <button className="text-button" onClick={() => setRevision(v => v + 1)}>{tr ? 'Geçmişi yenile' : 'Refresh history'}</button>
    {error && <p role="alert" className="error">{error}</p>}
    {history?.results.length === 0 && <p>{tr ? 'Henüz atama yok.' : 'No customer assignments yet.'}</p>}
    {!!history?.results.length && <table><thead><tr>
      <th>{tr ? 'Atama' : 'Assignment'}</th><th>{tr ? 'Ürün / kayıt' : 'Product / item'}</th>
      <th>{tr ? 'Müşteri' : 'Customer'}</th><th>{tr ? 'Personel' : 'Staff'}</th><th>{tr ? 'Zaman' : 'Time'}</th>
      <th>{tr ? 'Kod' : 'Code'}</th>
    </tr></thead><tbody>{history.results.map(a => <tr key={a.id}><td>#{a.id}</td><td>{a.product_name} · #{a.item_id}</td>
      <td>#{a.customer_id}</td><td>{a.staff_username}</td><td>{new Date(a.assigned_at).toLocaleString()}</td>
      <td><AssignedCode id={a.id} /></td></tr>)}</tbody></table>}
    {(history?.previous || history?.next) && <nav className="inventory-actions">
      <button disabled={!history.previous} onClick={() => setPage(v => v - 1)}>{tr ? 'Önceki' : 'Previous'}</button>
      <span>{page}</span><button disabled={!history.next} onClick={() => setPage(v => v + 1)}>{tr ? 'Sonraki' : 'Next'}</button>
    </nav>}
  </>;
}

function AssignedCode({ id }: { id: number }) {
  const tr = useLocale().locale === 'tr';
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function toggle() {
    if (code) { setCode(''); return; }
    setError(''); setBusy(true);
    try { setCode((await api<{ code: string }>(`assignments/${id}/code/`, {})).code); }
    catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }
  return <><button className="text-button" disabled={busy} onClick={toggle}>
    {code ? (tr ? 'Gizle' : 'Hide code') : (tr ? 'Kodu göster' : 'Reveal code')}</button>
    {code && <code>{code}</code>}{error && <span role="alert">{error}</span>}</>;
}
