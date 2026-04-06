import { useState, useEffect } from 'react';
import { api, type DashboardStats } from '../api';

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.stats().then(r => setStats(r.stats)).catch(e => setError(e.message));
  }, []);

  if (error) return <div style={{ color: '#dc2626' }}>Error: {error}</div>;
  if (!stats) return <div>Loading...</div>;

  const typeLabels: Record<string, string> = { MATERIAL: 'Material Aid', COMPANION: 'Companion', SOS: 'SOS' };
  const statusLabels: Record<string, string> = {
    PENDING: 'Pending', ACCEPTED: 'Accepted', IN_PROGRESS: 'In Progress',
    COMPLETED: 'Completed', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
  };

  return (
    <div>
      <h2 style={{ fontSize: 20, fontWeight: 600, marginBottom: 20 }}>Dashboard</h2>

      <div className="stat-grid">
        <div className="stat-card">
          <h3>Total Users</h3>
          <div className="value">{stats.users.total}</div>
        </div>
        <div className="stat-card">
          <h3>Active Helpers</h3>
          <div className="value">{stats.users.helpers}</div>
        </div>
        <div className="stat-card">
          <h3>Total Requests</h3>
          <div className="value">{stats.requests.total}</div>
        </div>
        <div className="stat-card">
          <h3>Active Now</h3>
          <div className="value" style={{ color: stats.requests.active > 0 ? '#16a34a' : undefined }}>
            {stats.requests.active}
          </div>
        </div>
        <div className="stat-card">
          <h3>Pending Complaints</h3>
          <div className="value" style={{ color: stats.complaints.pending > 0 ? '#dc2626' : undefined }}>
            {stats.complaints.pending}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <div className="card">
          <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Requests by Type</h3>
          {Object.entries(stats.requests.byType).length === 0
            ? <p style={{ color: '#9ca3af' }}>No requests yet</p>
            : Object.entries(stats.requests.byType).map(([type, count]) => (
                <div key={type} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span>{typeLabels[type] || type}</span>
                  <strong>{count}</strong>
                </div>
              ))
          }
        </div>
        <div className="card">
          <h3 style={{ fontWeight: 600, marginBottom: 12 }}>Requests by Status</h3>
          {Object.entries(stats.requests.byStatus).length === 0
            ? <p style={{ color: '#9ca3af' }}>No requests yet</p>
            : Object.entries(stats.requests.byStatus).map(([status, count]) => (
                <div key={status} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                  <span>{statusLabels[status] || status}</span>
                  <strong>{count}</strong>
                </div>
              ))
          }
        </div>
      </div>
    </div>
  );
}
