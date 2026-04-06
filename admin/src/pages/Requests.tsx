import { useState, useEffect } from 'react';
import { api, type HelpRequestItem, type HelpRequestDetail, type Pagination } from '../api';

const STATUS_BADGE: Record<string, string> = {
  PENDING: 'badge-yellow', ACCEPTED: 'badge-blue', IN_PROGRESS: 'badge-green',
  COMPLETED: 'badge-gray', CANCELLED: 'badge-red', EXPIRED: 'badge-gray',
};
const TYPE_LABEL: Record<string, string> = { MATERIAL: 'Material', COMPANION: 'Companion', SOS: 'SOS' };
const MATERIAL_LABEL: Record<string, string> = {
  SANITARY_PAD: 'Sanitary Pad', TISSUE: 'Tissue', MEDICINE: 'Medicine', POWER_BANK: 'Power Bank', OTHER: 'Other',
};

export function RequestsPage() {
  const [requests, setRequests] = useState<HelpRequestItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, pages: 0 });
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [detail, setDetail] = useState<HelpRequestDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const load = (page = 1) => {
    setLoading(true);
    const params: Record<string, string> = { page: String(page) };
    if (typeFilter) params.type = typeFilter;
    if (statusFilter) params.status = statusFilter;
    api.requests(params)
      .then(r => { setRequests(r.requests); setPagination(r.pagination); })
      .finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const showDetail = async (id: string) => {
    const r = await api.request(id);
    setDetail(r.request);
  };

  if (detail) {
    return (
      <div>
        <button className="btn-ghost" onClick={() => setDetail(null)} style={{ marginBottom: 16 }}>Back to list</button>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 16 }}>
          Request Detail
          <span className={`badge ${STATUS_BADGE[detail.status]}`} style={{ marginLeft: 8 }}>{detail.status}</span>
        </h2>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
          <div className="card">
            <h3 style={{ fontWeight: 600, marginBottom: 8 }}>Info</h3>
            <p>Type: {TYPE_LABEL[detail.type]}</p>
            {detail.materialType && <p>Material: {MATERIAL_LABEL[detail.materialType] || detail.materialType}</p>}
            <p>Location: {detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)}</p>
            <p>Created: {new Date(detail.createdAt).toLocaleString()}</p>
          </div>
          <div className="card">
            <h3 style={{ fontWeight: 600, marginBottom: 8 }}>Participants</h3>
            <p>Requester: {detail.requester.nickname} ({detail.requester.phone})</p>
            {detail.helper && <p>Helper: {detail.helper.nickname} ({detail.helper.phone})</p>}
          </div>
        </div>

        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Timeline ({detail.timelineEvents.length} events)</h3>
          {detail.timelineEvents.map(e => (
            <div key={e.id} style={{ display: 'flex', gap: 12, padding: '6px 0', borderBottom: '1px solid #f3f4f6' }}>
              <span style={{ fontSize: 12, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                {new Date(e.createdAt).toLocaleTimeString()}
              </span>
              <span className="badge badge-blue" style={{ fontSize: 11 }}>{e.action}</span>
            </div>
          ))}
        </div>

        <div className="card">
          <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Evidence ({detail.evidenceRecords.length} records)</h3>
          {detail.evidenceRecords.length === 0
            ? <p style={{ color: '#9ca3af' }}>No evidence records</p>
            : detail.evidenceRecords.map(e => (
                <div key={e.id} style={{ padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 14 }}>
                  <span className="badge badge-gray">{e.type}</span>
                  <span style={{ marginLeft: 8, color: '#6b7280' }}>
                    Retain until: {new Date(e.retainUntil).toLocaleDateString()}
                  </span>
                  {e.sha256Hash && (
                    <span style={{ marginLeft: 8, fontFamily: 'monospace', fontSize: 11, color: '#9ca3af' }}>
                      {e.sha256Hash.substring(0, 16)}...
                    </span>
                  )}
                </div>
              ))
          }
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header"><h2>Help Requests</h2></div>

      <div className="filters">
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
          <option value="">All types</option>
          <option value="MATERIAL">Material</option>
          <option value="COMPANION">Companion</option>
          <option value="SOS">SOS</option>
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="ACCEPTED">Accepted</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <button className="btn-primary" onClick={() => load(1)}>Filter</button>
      </div>

      {loading ? <p>Loading...</p> : (
        <>
          <table>
            <thead>
              <tr>
                <th>Type</th><th>Status</th><th>Material</th>
                <th>Requester</th><th>Helper</th>
                <th>Complaints</th><th>Evidence</th><th>Created</th><th></th>
              </tr>
            </thead>
            <tbody>
              {requests.map(r => (
                <tr key={r.id}>
                  <td><span className="badge badge-blue">{TYPE_LABEL[r.type]}</span></td>
                  <td><span className={`badge ${STATUS_BADGE[r.status]}`}>{r.status}</span></td>
                  <td>{r.materialType ? MATERIAL_LABEL[r.materialType] : '-'}</td>
                  <td>{r.requester.nickname}</td>
                  <td>{r.helper?.nickname || '-'}</td>
                  <td>{r._count.complaints || '-'}</td>
                  <td>{r._count.evidenceRecords || '-'}</td>
                  <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                  <td><button className="btn-ghost" style={{ padding: '4px 8px', fontSize: 12 }} onClick={() => showDetail(r.id)}>View</button></td>
                </tr>
              ))}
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
