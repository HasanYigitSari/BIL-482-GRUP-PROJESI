import { useEffect, useState, type FormEvent } from 'react';
import StockPolicy from './StockPolicy';
import CustomerAssignments from './CustomerAssignments';
import { api } from '../lib/api';
import type { Role } from '../lib/auth';
import { useLocale } from '../lib/i18n';
import { getProducts, inventoryError, type Product } from '../lib/inventory';

type Item = { id: number; state: 'available' | 'assigned' | 'invalidated'; created_at: string };
type ItemPage = { results: Item[]; next: string | null; previous: string | null };
type Outcome = { row: number; status: 'accepted' | 'duplicate' | 'invalid' };

export default function StaffInventory({ role, userId }: { role: Role; userId: number }) {
  const tr = useLocale().locale === 'tr';
  const [products, setProducts] = useState<Product[]>([]);
  const [selection, setSelection] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const selected = products.find(product => product.id === selection) ?? products[0];
  function refresh() { setRevision(value => value + 1); }

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const catalog = await getProducts(controller.signal);
        if (!controller.signal.aborted) {
          setProducts(catalog.products); setError('');
          if (catalog.role !== role) window.dispatchEvent(new Event('role-changed'));
        }
      } catch (cause) {
        if (!controller.signal.aborted) setError(inventoryError(cause));
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(load, 4000);
      }
    }
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [revision, role]);

  return <><section className="panel staff-panel">
    <h2>{tr ? 'Stok yönetimi' : 'Stock inventory'}</h2>
    {error && <p className="error" role="alert">{error}</p>}
    {selected && <>
      <label>{tr ? 'Ürün türü' : 'Product type'}
        <select aria-label={tr ? 'Ürün türü' : 'Product type'} value={selected.id} onChange={event => setSelection(Number(event.target.value))}>
          {products.map(p => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
        </select>
      </label>
      <dl className="stock-counts">
        <div><dt>{tr ? 'Kullanılabilir' : 'Available'}</dt><dd>{selected.available_count}</dd></div>
        <div><dt>{tr ? 'Atanmış' : 'Assigned'}</dt><dd>{selected.assigned_count}</dd></div>
        <div><dt>{tr ? 'Geçersiz' : 'Invalidated'}</dt><dd>{selected.invalidated_count}</dd></div>
      </dl>
      {role === 'administrator' && <StockPolicy key={`policy-${selected.id}`} productId={selected.id} />}
      <StockItems key={selected.id} product={selected} canEdit={role !== 'viewer'} refresh={refresh} />
    </>}
    {role === 'administrator' && <ProductForm key={selected?.id} selected={selected}
      onSave={id => { setSelection(id); refresh(); }} />}
  </section>
    {role !== 'viewer' && <CustomerAssignments userId={userId} product={selected} refreshStock={refresh} />}
  </>;
}

function StockItems({ product, canEdit, refresh }: { product: Product; canEdit: boolean; refresh: () => void }) {
  const tr = useLocale().locale === 'tr';
  const [codes, setCodes] = useState('');
  const [rows, setRows] = useState<Outcome[]>([]);
  const [rejectedOnly, setRejectedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ItemPage | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const url = `products/${product.id}/`;
  useEffect(() => {
    const controller = new AbortController();
    api<ItemPage>(`${url}items/?page=${page}`, undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setItems(data); })
      .catch(cause => { if (!controller.signal.aborted) setError(inventoryError(cause)); });
    return () => controller.abort();
  }, [url, page, revision, product.available_count, product.assigned_count, product.invalidated_count]);

  async function mutate(item?: Item) {
    setBusy(true); setError('');
    try {
      if (item) {
        await api(`${url}items/${item.id}/invalidate/`, {});
      } else {
        const result = await api<{ rows: Outcome[] }>(`${url}import/`, { codes: codes.split(/\r?\n/) });
        setRows(result.rows);
        setRejectedOnly(false);
        setCodes('');
        setPage(1);
      }
      setRevision(v => v + 1); refresh();
    } catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }

  const statusLabels = {
    accepted: tr ? 'Kabul edildi' : 'Accepted',
    duplicate: tr ? 'Reddedildi · yinelenen kod' : 'Rejected · duplicate code',
    invalid: tr ? 'Reddedildi · geçersiz biçim' : 'Rejected · invalid format',
    available: tr ? 'Kullanılabilir' : 'Available', assigned: tr ? 'Atanmış' : 'Assigned',
    invalidated: tr ? 'Geçersiz' : 'Invalidated',
  };
  const acceptedCount = rows.filter(row => row.status === 'accepted').length;
  const rejectedCount = rows.length - acceptedCount;
  const visibleRows = rejectedOnly ? rows.filter(row => row.status !== 'accepted') : rows;
  return <>
    {canEdit && <>
      <form onSubmit={event => { event.preventDefault(); void mutate(); }}>
        <label>{tr ? 'Kodları içe aktar' : 'Import codes'}
          <textarea rows={4} required maxLength={60000} autoComplete="off" spellCheck={false}
            value={codes} onChange={event => setCodes(event.target.value)} />
        </label>
        <small>{tr ? 'Satır başına bir kod, en fazla 100 satır. Her kod boşluksuz 1–2000 karakter olmalıdır.' :
          'One code per line, up to 100 rows. Each code takes 1–2,000 characters without spaces.'}</small>
        <button className="button primary compact" disabled={busy}>{tr ? 'İçe aktar' : 'Import batch'}</button>
      </form>
      {rows.length > 0 && <div className="import-results" aria-live="polite">
        <div className="import-results-header">
          <div className="import-totals" role="status">
            <span className="import-total import-total-accepted">
              {tr ? `${acceptedCount} kabul edildi` : `${acceptedCount} accepted`}
            </span>
            <span className="import-total import-total-rejected">
              {tr ? `${rejectedCount} reddedildi` : `${rejectedCount} rejected`}
            </span>
          </div>
          <label className="import-filter-toggle">
            <input
              type="checkbox"
              checked={rejectedOnly}
              onChange={event => setRejectedOnly(event.target.checked)}
            />
            <span>{tr ? 'Sadece reddedilenleri göster' : 'Show rejected only'}</span>
          </label>
        </div>
        {visibleRows.length === 0 ? (
          <p className="import-empty" role="status">
            {tr ? 'Bu grupta reddedilen satır yok.' : 'No rejected rows in this batch.'}
          </p>
        ) : (
          <ol className="import-results-list" aria-label={tr ? 'Satır sonuçları' : 'Import results'}>
            {visibleRows.map(row => (
              <li key={row.row} value={row.row} className={`import-row import-row-${row.status}`}>
                <span className="import-row-num">{tr ? `Satır ${row.row}` : `Row ${row.row}`}</span>
                <span className="import-row-sep" aria-hidden="true">—</span>
                <span>{statusLabels[row.status]}</span>
              </li>
            ))}
          </ol>
        )}
      </div>}
    </>}
    {error && <p className="error" role="alert">{error}</p>}
    <h3>{tr ? 'Envanter kayıtları' : 'Inventory items'}</h3>
    {items?.results.length === 0 && <p>{tr ? 'Bu ürün için kayıt yok.' : 'No items for this product yet.'}</p>}
    {!!items?.results.length && <table>
      <thead><tr><th>ID</th><th>{tr ? 'Durum' : 'State'}</th><th>{tr ? 'Oluşturulma' : 'Created'}</th>
        {canEdit && <th>{tr ? 'İşlem' : 'Action'}</th>}</tr></thead>
      <tbody>{items.results.map(item => <tr key={item.id}><td>#{item.id}</td><td>{statusLabels[item.state]}</td>
        <td>{new Date(item.created_at).toLocaleDateString()}</td>{canEdit && <td>{item.state === 'available' &&
          <button className="text-button" disabled={busy} onClick={() => { void mutate(item); }}>
            {tr ? 'Geçersiz kıl' : 'Invalidate'}
          </button>}</td>}</tr>)}</tbody>
    </table>}
    {(items?.previous || items?.next) && <nav className="inventory-actions">
      <button disabled={!items.previous} onClick={() => setPage(page - 1)}>{tr ? 'Önceki' : 'Previous'}</button>
      <span>{page}</span><button disabled={!items.next} onClick={() => setPage(page + 1)}>{tr ? 'Sonraki' : 'Next'}</button>
    </nav>}
  </>;
}

function ProductForm({ selected, onSave }: { selected?: Product; onSave: (id: number) => void }) {
  const tr = useLocale().locale === 'tr';
  const [mode, setMode] = useState('create');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(''); setNotice('');
    try {
      const product = await api<{ id: number }>(mode === 'edit' ? `products/${selected!.id}/` : 'products/',
        { name: fields.get('name'), code: fields.get('code') });
      onSave(product.id); setNotice(tr ? 'Kaydedildi.' : 'Product saved.');
    } catch (cause) { setError(inventoryError(cause)); }
    finally { setBusy(false); }
  }
  return <details><summary>{tr ? 'Ürün türlerini yönet' : 'Manage product types'}</summary>
    <form onSubmit={save}>
      <select aria-label={tr ? 'Ürün işlemi' : 'Product action'} value={mode} onChange={event => setMode(event.target.value)}>
        <option value="create">{tr ? 'Yeni ürün türü' : 'Create product type'}</option>
        {selected && <option value="edit">{tr ? 'Seçili ürünü düzenle' : 'Edit selected product'}</option>}
      </select>
      <fieldset key={mode} disabled={busy}>
        <label>{tr ? 'Ürün adı' : 'Product name'}<input required name="name" maxLength={120} defaultValue={mode === 'edit' ? selected?.name : ''} /></label>
        <label>{tr ? 'Ürün kodu' : 'Product code'}<input required name="code" pattern="[A-Za-z0-9_\-]+" maxLength={50} defaultValue={mode === 'edit' ? selected?.code : ''} /></label>
        <button className="button secondary compact">{tr ? 'Ürünü kaydet' : 'Save product'}</button>
      </fieldset>
    </form>
    {error && <p role="alert" className="error">{error}</p>}{notice && <p role="status">{notice}</p>}
  </details>;
}
