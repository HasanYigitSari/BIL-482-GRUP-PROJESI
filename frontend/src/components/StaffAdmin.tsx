import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import type { Role, User } from '../lib/auth';
import { useLocale } from '../lib/i18n';
import { inventoryError } from '../lib/inventory';

type Staff = User & { is_active: boolean; enrolled: boolean; awaiting_activation: boolean };
type Fields = { role?: Role; is_active?: boolean };

export default function StaffAdmin({ userId }: { userId: number }) {
  const tr = useLocale().locale === 'tr';
  const [staff, setStaff] = useState<Staff[]>([]);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const labels = { viewer: tr ? 'İzleyici' : 'Viewer', operator: tr ? 'Operatör' : 'Operator', administrator: tr ? 'Yönetici' : 'Administrator' };
  const options = Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>);

  useEffect(() => {
    const controller = new AbortController();
    api<{ staff: Staff[] }>('auth/staff/', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setStaff(data.staff); })
      .catch(cause => { if (!controller.signal.aborted) setError(inventoryError(cause)); });
    return () => controller.abort();
  }, [revision]);

  async function save(path: string, body: Fields & { username?: string }) {
    setBusy(true); setError('');
    try {
      await api(path, body);
      setRevision(value => value + 1);
      return true;
    } catch (cause) { setError(inventoryError(cause)); return false; }
    finally { setBusy(false); }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const username = String(data.get('username')).trim().toLowerCase();
    if (await save('auth/staff/', { username, role: data.get('role') as Role })) form.reset();
  }

  return <section className="panel staff-panel">
    <h2>{tr ? 'Personel erişimi' : 'Staff access'}</h2>
    <form onSubmit={create}><fieldset disabled={busy} className="staff-fields">
      <label>{tr ? 'Yeni kullanıcı adı' : 'New username'}<input name="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9_]{3,30}" autoComplete="off" /></label>
      <label>{tr ? 'Başlangıç rolü' : 'Initial role'}<select name="role">{options}</select></label>
      <button className="button secondary compact">{tr ? 'Personel oluştur' : 'Create staff'}</button>
    </fieldset></form>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="text-button" onClick={() => setRevision(value => value + 1)}>{tr ? 'Personel listesini yenile' : 'Refresh staff list'}</button>
    <table><thead><tr><th>{tr ? 'Personel' : 'Staff'}</th><th>{tr ? 'Rol' : 'Role'}</th>
      <th>{tr ? 'Durum' : 'Status'}</th><th>{tr ? 'İşlem' : 'Action'}</th></tr></thead>
      <tbody>{staff.map(member => {
        const path = `auth/staff/${member.id}/`;
        return <tr key={member.id}><td>{member.username}</td><td>
          <select aria-label={`${member.username} role`} value={member.role} disabled={busy || userId === member.id}
            onChange={event => { void save(path, { role: event.target.value as Role }); }}>{options}</select>
        </td><td>{member.awaiting_activation ? (tr ? 'Etkinleştirme bekliyor' : 'Awaiting activation') : !member.is_active ? (tr ? 'Devre dışı' : 'Disabled') : member.enrolled ?
          (tr ? 'Etkin' : 'Active') : (tr ? 'Kayıt bekleniyor' : 'Awaiting enrollment')}</td>
          <td>{member.id !== userId && <>
            <button className="text-button" disabled={busy} onClick={() => { void save(path, { is_active: !member.is_active }); }}>
              {member.is_active ? (tr ? 'Devre dışı bırak' : 'Disable') : (tr ? 'Etkinleştir' : 'Activate')}
            </button>
          </>}</td></tr>;
      })}</tbody>
    </table>
  </section>;
}
