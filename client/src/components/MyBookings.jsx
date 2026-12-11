import { useState } from 'react';
import EditBookingForm from './EditBookingForm.jsx';
import { formatHour } from './SlotGrid.jsx';

export default function MyBookings({ bookings, rules, now, onCancel, onSaved }) {
  const [editingId, setEditingId] = useState(null);

  return (
    <section className="card">
      <h2>My bookings</h2>
      {bookings.length === 0 && <p className="muted">No upcoming bookings.</p>}
      <ul className="list">
        {bookings.map((booking) => (
          <li key={booking._id}>
            <div>
              <strong>{booking.resource?.name ?? 'Removed resource'}</strong>
              <span className="muted">
                {booking.date} · {formatHour(booking.hours[0])}–{formatHour(booking.hours.at(-1) + 1)} ·{' '}
                {booking.purpose}
              </span>
            </div>
            <span className="actions">
              <button className="secondary" onClick={() => setEditingId(booking._id)}>
                Edit
              </button>
              <button className="secondary" onClick={() => onCancel(booking)}>
                Cancel
              </button>
            </span>
            {editingId === booking._id && (
              <EditBookingForm
                booking={booking}
                rules={rules}
                now={now}
                onSaved={onSaved}
                onClose={() => setEditingId(null)}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
