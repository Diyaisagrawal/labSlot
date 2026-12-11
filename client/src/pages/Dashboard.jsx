import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import AdminPanel from '../components/AdminPanel.jsx';
import BookingPanel from '../components/BookingPanel.jsx';
import MyBookings from '../components/MyBookings.jsx';
import PasswordForm from '../components/PasswordForm.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [catalog, setCatalog] = useState(null); // { resources, rules, now }
  const [bookings, setBookings] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0); // bump to reload the slot grid

  const refresh = useCallback(async () => {
    try {
      const [resourceData, bookingData] = await Promise.all([api('/resources'), api('/bookings/mine')]);
      setCatalog(resourceData);
      setBookings(bookingData.bookings);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  // Reload every minute and on tab focus, so past slots and the date stay current.
  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, 60_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [refresh]);

  async function cancelBooking(booking) {
    if (!window.confirm('Cancel this booking?')) return;
    try {
      await api(`/bookings/${booking._id}`, { method: 'DELETE' });
      await reloadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function reloadAll() {
    await refresh();
    setVersion((v) => v + 1);
  }

  const resources = catalog?.resources ?? [];
  const selected = resources.find((r) => r._id === selectedId) ?? resources[0];

  return (
    <>
      <header>
        <h1>LabSlot</h1>
        <span>
          {user.name}
          {user.role === 'admin' && ' (admin)'}
          <button className="link" onClick={logout}>Sign out</button>
        </span>
      </header>

      {error && <p className="error banner" role="alert">{error}</p>}
      {!catalog && !error && <p className="banner muted">Loading…</p>}

      {catalog && (
        <main className="layout">
          <nav className="stack" aria-label="Resources">
            {resources.length === 0 && <p className="muted">No resources yet.</p>}
            {resources.map((resource) => (
              <button
                key={resource._id}
                className={`resource ${resource._id === selected?._id ? 'active' : ''}`}
                onClick={() => setSelectedId(resource._id)}
              >
                <strong>{resource.name}</strong>
                <span>{resource.location}</span>
              </button>
            ))}
          </nav>

          <div className="stack">
            {selected && (
              <BookingPanel
                key={selected._id} // new resource = fresh form
                refreshKey={version}
                resource={selected}
                rules={catalog.rules}
                now={catalog.now}
                onBooked={refresh}
              />
            )}
            <MyBookings
              bookings={bookings}
              rules={catalog.rules}
              now={catalog.now}
              onCancel={cancelBooking}
              onSaved={reloadAll}
            />
            {user.role === 'admin' && <AdminPanel selected={selected} onChange={refresh} />}
            <PasswordForm />
          </div>
        </main>
      )}
    </>
  );
}
