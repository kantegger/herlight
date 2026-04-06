import { useState, useEffect, type ReactNode } from 'react';
import { getToken, setToken, api } from './api';
import { LoginPage } from './pages/Login';
import { DashboardPage } from './pages/Dashboard';
import { UsersPage } from './pages/Users';
import { RequestsPage } from './pages/Requests';
import { ComplaintsPage } from './pages/Complaints';
import { AuditLogPage } from './pages/AuditLog';
import { CommunitiesPage } from './pages/Communities';

type Page = 'dashboard' | 'users' | 'requests' | 'complaints' | 'audit' | 'communities';

const NAV_ITEMS: { key: Page; label: string }[] = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'users', label: 'Users' },
  { key: 'requests', label: 'Requests' },
  { key: 'complaints', label: 'Complaints' },
  { key: 'audit', label: 'Audit Log' },
  { key: 'communities', label: 'Communities' },
];

export function App() {
  const [loggedIn, setLoggedIn] = useState(!!getToken());
  const [page, setPage] = useState<Page>('dashboard');

  if (!loggedIn) {
    return <LoginPage onLogin={() => setLoggedIn(true)} />;
  }

  const pages: Record<Page, ReactNode> = {
    dashboard: <DashboardPage />,
    users: <UsersPage />,
    requests: <RequestsPage />,
    complaints: <ComplaintsPage />,
    audit: <AuditLogPage />,
    communities: <CommunitiesPage />,
  };

  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      {/* Sidebar */}
      <nav style={{
        width: 220, background: '#1e293b', color: 'white', padding: '20px 0',
        display: 'flex', flexDirection: 'column',
      }}>
        <div style={{ padding: '0 20px 24px', borderBottom: '1px solid #334155' }}>
          <h1 style={{ fontSize: 18, fontWeight: 700 }}>HerLight</h1>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>Admin Panel</div>
        </div>
        <div style={{ flex: 1, padding: '12px 0' }}>
          {NAV_ITEMS.map(item => (
            <button
              key={item.key}
              onClick={() => setPage(item.key)}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '10px 20px', border: 'none', cursor: 'pointer',
                background: page === item.key ? '#334155' : 'transparent',
                color: page === item.key ? 'white' : '#94a3b8',
                fontSize: 14, fontWeight: page === item.key ? 600 : 400,
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div style={{ padding: '12px 20px', borderTop: '1px solid #334155' }}>
          <button
            onClick={() => { setToken(null); setLoggedIn(false); }}
            style={{ background: 'transparent', color: '#94a3b8', border: 'none', cursor: 'pointer', fontSize: 14 }}
          >
            Logout
          </button>
        </div>
      </nav>

      {/* Main content */}
      <main style={{ flex: 1, padding: 24, overflow: 'auto' }}>
        {pages[page]}
      </main>
    </div>
  );
}
