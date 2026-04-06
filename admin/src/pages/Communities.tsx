import { useState, useEffect } from 'react';
import { api, type Community } from '../api';

export function CommunitiesPage() {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ code: '', name: '', description: '' });

  const load = () => {
    setLoading(true);
    api.communities().then(r => setCommunities(r.communities)).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createCommunity(form);
    setForm({ code: '', name: '', description: '' });
    setShowCreate(false);
    load();
  };

  const toggleActive = async (id: string, isActive: boolean) => {
    await api.updateCommunity(id, { isActive: !isActive });
    load();
  };

  return (
    <div>
      <div className="page-header">
        <h2>Communities</h2>
        <button className="btn-primary" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? 'Cancel' : 'Create Community'}
        </button>
      </div>

      {showCreate && (
        <div className="card" style={{ marginBottom: 16 }}>
          <form onSubmit={handleCreate} style={{ display: 'flex', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4 }}>Code</label>
              <input value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} required
                placeholder="CAMPUS2026" style={{ width: 160 }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4 }}>Name</label>
              <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required
                placeholder="Community name" style={{ width: 200 }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 500, marginBottom: 4 }}>Description</label>
              <input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Optional description" style={{ width: '100%' }} />
            </div>
            <button type="submit" className="btn-primary">Create</button>
          </form>
        </div>
      )}

      {loading ? <p>Loading...</p> : (
        <table>
          <thead>
            <tr>
              <th>Code</th><th>Name</th><th>Description</th>
              <th>Members</th><th>Active</th><th>Created</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {communities.map(c => (
              <tr key={c.id}>
                <td style={{ fontFamily: 'monospace', fontWeight: 600 }}>{c.code}</td>
                <td>{c.name}</td>
                <td style={{ color: '#6b7280' }}>{c.description || '-'}</td>
                <td>{c.memberCount}</td>
                <td>
                  <span className={`badge ${c.isActive ? 'badge-green' : 'badge-red'}`}>
                    {c.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                <td>
                  <button
                    className={c.isActive ? 'btn-ghost' : 'btn-primary'}
                    style={{ padding: '4px 8px', fontSize: 12 }}
                    onClick={() => toggleActive(c.id, c.isActive)}
                  >
                    {c.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
            {communities.length === 0 && (
              <tr><td colSpan={7} style={{ textAlign: 'center', color: '#9ca3af', padding: 40 }}>No communities. Create one to get started.</td></tr>
            )}
          </tbody>
        </table>
      )}
    </div>
  );
}
