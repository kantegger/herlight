import { useState, useEffect } from 'react';
import { api, type ComplaintItem, type Pagination } from '../api';

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'badge-yellow', REVIEWING: 'badge-blue', RESOLVED: 'badge-green', DISMISSED: 'badge-gray',
};

export function ComplaintsPage() {
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, pages: 0 });
  const [statusFilter, setStatusFilter] = useState('PENDING');
  const [loading, setLoading] = useState(true);

  const load = (page = 1) => {
    setLoading(true);
    const params: Record<string, string> = { page: String(page) };
    if (statusFilter) params.status = statusFilter;
    api.complaints(params)
      .then(r => { setComplaints(r.complaints); setPagination(r.pagination); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const handleResolve = async (id: string, status: 'RESOLVED' | 'DISMISSED') => {
    const resolution = prompt(`${status === 'RESOLVED' ? 'Resolution' : 'Dismissal reason'}:`);
    if (!resolution) return;
    await api.resolveComplaint(id, status, resolution);
    load(pagination.page);
  };

  return (
    <div>
      <div className="page-header"><h2>Complaints</h2></div>

      <div className="filters">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All</option>
          <option value="PENDING">Pending</option>
          <option value="REVIEWING">Reviewing</option>
          <option value="RESOLVED">Resolved</option>
          <option value="DISMISSED">Dismissed</option>
        </select>
        <button className="btn-primary" onClick={() => load(1)}>Filter</button>
      </div>

      {loading ? <p>Loading...</p> : (
        <>
          <table>
            <thead>
              <tr>
                <th>Status</th><th>Complainant</th><th>Respondent</th>
                <th>Request</th><th>Reason</th><th>Created</th><th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map(c => (
                <tr key={c.id}>
                  <td><span className={`badge ${STATUS_BADGE[c.status]}`}>{c.status}</span></td>
                  <td>{c.complainant.nickname}<br/><span style={{ fontSize: 12, color: '#9ca3af' }}>{c.complainant.phone}</span></td>
                  <td>{c.respondent.nickname}<br/><span style={{ fontSize: 12, color: '#9ca3af' }}>{c.respondent.phone}</span></td>
                  <td><span className="badge badge-blue">{c.request.type}</span></td>
                  <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.reason}</td>
                  <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                  <td>
                    {(c.status === 'PENDING' || c.status === 'REVIEWING') && (
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn-danger" style={{ padding: '4px 8px', fontSize: 12 }}
                          onClick={() => handleResolve(c.id, 'RESOLVED')}>Resolve</button>
                        <button className="btn-ghost" style={{ padding: '4px 8px', fontSize: 12 }}
                          onClick={() => handleResolve(c.id, 'DISMISSED')}>Dismiss</button>
                      </div>
                    )}
                    {c.resolution && <span style={{ fontSize: 12, color: '#6b7280' }}>{c.resolution}</span>}
                  </td>
                </tr>
              ))}
              {complaints.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: 'center', color: '#9ca3af', padding: 40 }}>No complaints found</td></tr>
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
