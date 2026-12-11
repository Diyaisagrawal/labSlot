import { useState } from 'react';
import { api } from '../api/client.js';
import { addDays } from '../utils.js';
import { formatHour } from './SlotGrid.jsx';

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The server re-checks every rule; this form only collects the new values. */
export default function EditBookingForm({ booking, rules, now, onSaved, onClose }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const { date, startHour, duration, purpose } = Object.fromEntries(new FormData(event.target));
    setBusy(true);
    setError('');
    try {
      await api(`/bookings/${booking._id}`, {
        method: 'PATCH',
        body: { date, startHour: Number(startHour), duration: Number(duration), purpose },
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form className="stack edit" onSubmit={handleSubmit}>
      <label>
        New date
        <input name="date" type="date" required defaultValue={booking.date} min={now.date} max={addDays(now.date, rules.maxDaysAhead)} />
      </label>
      <label>
        Start
        <select name="startHour" defaultValue={booking.hours[0]}>
          {range(rules.openingHour, rules.closingHour - 1).map((hour) => (
            <option key={hour} value={hour}>{formatHour(hour)}</option>
          ))}
        </select>
      </label>
      <label>
        Hours
        <select name="duration" defaultValue={booking.hours.length}>
          {range(1, rules.maxHoursPerBooking).map((count) => (
            <option key={count} value={count}>{count}</option>
          ))}
        </select>
      </label>
      <label>
        New purpose
        <input name="purpose" required minLength={3} maxLength={200} defaultValue={booking.purpose} />
      </label>
      <button disabled={busy}>Save changes</button>
      <button type="button" className="secondary" onClick={onClose}>Discard</button>
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  );
}
