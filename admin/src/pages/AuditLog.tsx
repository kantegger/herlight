import { useState, useEffect } from 'react';
import { api, type AuditLogItem, type Pagination } from '../api';

export function AuditLogPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, pages: 0 });
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = (page = 1) => {
    setLoading(true);
    const params: Record<string, string> = { page: String(page) };
    if (actionFilter) params.action = actionFilter;
    api.auditLog(params)
      .then(r => { setLogs(r.logs); setPagination(r.pagination); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  return (
    <div>
      <div className="page-header"><h2>Audit Log</h2></div>

      <div className="filters">
        <input
          placeholder="Filter by action (e.g., user.ban, evidence.decrypt)..."
          value={actionFilter} onChange={e => setActionFilter(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && load(1)}
          style={{ width: 360 }}
        />
        <button className="btn-primary" onClick={() => load(1)}>Filter</button>
      </div>

      {loading ? <p>Loading...</p> : (
        <>
          <table>
            <thead>
              <tr>
                <th>Time</th><th>Actor</th><th>Action</th><th>Target</th><th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{new Date(l.createdAt).toLocaleString()}</td>
                  <td>{l.actor.nickname}<br/><span style={{ fontSize: 12, color: '#9ca3af' }}>{l.actor.phone}</span></td>
                  <td><span className="badge badge-blue">{l.action}</span></td>
                  <td style={{ fontFamily: 'monospace', fontSize: 13 }}>{l.target}</td>
                  <td style={{ fontSize: 12, color: '#6b7280', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {l.metadata ? JSON.stringify(l.metadata) : '-'}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: '#9ca3af', padding: 40 }}>No audit logs</td></tr>
              )}
            </tbody>
          </table>
          <div className="pagination">
            <button className="btn-ghost" disabled={pagination.page <= 1} onClick={() => load(pagination.page - 1)}>Prev</button>
            <span style={{ fontSize: 14, color: '#6b7280' }}>Page {pagination.page} of {pagination.pages}</span>
            <button className="btn-ghost" disabled={pagination.page >= pagination.pages} onClick={() => load(pagination.page + 1)}>Next</button>
          </div>
        </>
      )}
    </div>
  );
}
