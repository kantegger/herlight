import { useState, useEffect } from 'react';
import { api, type User, type Pagination } from '../api';

const ROLE_BADGE: Record<string, string> = { ADMIN: 'badge-red', AUDITOR: 'badge-yellow', USER: 'badge-gray' };
const LEVEL_BADGE: Record<string, string> = { GUARANTEED: 'badge-green', VERIFIED: 'badge-blue', BASIC: 'badge-gray' };

export function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, pages: 0 });
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = (page = 1) => {
    setLoading(true);
    const params: Record<string, string> = { page: String(page) };
    if (search) params.search = search;
    api.users(params)
      .then(r => { setUsers(r.users); setPagination(r.pagination); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleBan = async (id: string, nickname: string) => {
    const reason = prompt(`Ban user "${nickname}"? Enter reason:`);
    if (!reason) return;
    await api.banUser(id, reason);
    load(pagination.page);
  };

  return (
    <div>
      <div className="page-header">
        <h2>Users</h2>
      </div>

      <div className="filters">
        <input
          placeholder="Search by phone or nickname..."
          value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && load(1)}
          style={{ width: 280 }}
        />
        <button className="btn-primary" onClick={() => load(1)}>Search</button>
      </div>

      {loading ? <p>Loading...</p> : (
        <>
          <table>
            <thead>
              <tr>
                <th>Nickname</th>
                <th>Phone</th>
                <th>Role</th>
                <th>Level</th>
                <th>Score</th>
                <th>Helper</th>
                <th>Community</th>
                <th>Joined</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u.id}>
                  <td>{u.nickname}</td>
                  <td style={{ fontFamily: 'monospace' }}>{u.phone}</td>
                  <td><span className={`badge ${ROLE_BADGE[u.role]}`}>{u.role}</span></td>
                  <td><span className={`badge ${LEVEL_BADGE[u.verificationLevel]}`}>{u.verificationLevel}</span></td>
                  <td>{u.luminanceScore}</td>
                  <td>{u.isHelper ? 'Yes' : '-'}</td>
                  <td>{u.communityCode || '-'}</td>
                  <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                  <td>
                    {u.role === 'USER' && (
                      <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }}
                        onClick={() => handleBan(u.id, u.nickname)}>
                        Ban
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="pagination">
            <button className="btn-ghost" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Prev</button>
            <span style={{ fontSize: 14, color: '#6b7280' }}>
              Page {pagination.page} of {pagination.pages} ({pagination.total} total)
            </span>
            <button className="btn-ghost" disabled={pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)}>Next</button>
          </div>
        </>
      )}
    </div>
  );
}
