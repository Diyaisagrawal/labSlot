import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { addDays, nextSelection } from '../utils.js';
import SlotGrid, { formatHour } from './SlotGrid.jsx';

export default function BookingPanel({ resource, rules, now, refreshKey, onBooked }) {
  const [date, setDate] = useState(now.date);
  const [booked, setBooked] = useState(null); // null = loading
  const [selected, setSelected] = useState([]);
  const [message, setMessage] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    async (isCurrent = () => true) => {
      try {
        const data = await api(`/resources/${resource._id}/availability?date=${date}`);
        if (isCurrent()) setBooked(data.booked);
      } catch (err) {
        if (isCurrent()) setMessage({ error: err.message });
      }
    },
    [resource._id, date],
  );

  // After midnight, move a stale date forward to the new "today".
  useEffect(() => {
    if (date < now.date) setDate(now.date);
  }, [date, now.date]);

  // Ignore a slow response if the user has already moved to another date.
  useEffect(() => {
    let current = true;
    setBooked(null);
    setMessage({});
    setSelected([]);
    load(() => current);
    return () => {
      current = false;
    };
  }, [load, refreshKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.target;
    setBusy(true);
    setMessage({});
    try {
      await api('/bookings', {
        method: 'POST',
        body: {
          resourceId: resource._id,
          date,
          startHour: selected[0],
          duration: selected.length,
          purpose: new FormData(form).get('purpose'),
        },
      });
      form.reset();
      setMessage({ success: 'Booking confirmed' });
      onBooked();
    } catch (err) {
      setMessage({ error: err.message });
    }
    // Refresh either way: after a conflict the grid is out of date.
    setSelected([]);
    await load();
    setBusy(false);
  }

  return (
    <section className="card stack">
      <div>
        <h2>{resource.name}</h2>
        <p className="muted">
          {resource.location}
          {resource.description && ` · ${resource.description}`}
        </p>
      </div>

      <label>
        Date
        <input
          type="date"
          value={date}
          min={now.date}
          max={addDays(now.date, rules.maxDaysAhead)}
          onChange={(e) => {
            if (!e.target.value) return;
            setDate(e.target.value);
            setMessage({});
          }}
        />
      </label>

      {booked ? (
        <SlotGrid
          rules={rules}
          booked={booked}
          date={date}
          now={now}
          selected={selected}
          onSelect={(hour) => setSelected((s) => nextSelection(s, hour, rules.maxHoursPerBooking))}
        />
      ) : (
        <p className="muted">Loading slots…</p>
      )}

      <form className="stack" onSubmit={handleSubmit}>
        <label>
          Purpose
          <input name="purpose" required minLength={3} maxLength={200} placeholder="e.g. Training a vision model" />
        </label>
        <button disabled={busy || selected.length === 0}>
          {selected.length
            ? `Book ${formatHour(selected[0])}–${formatHour(selected.at(-1) + 1)}`
            : 'Select a time slot'}
        </button>
      </form>

      {message.error && <p className="error" role="alert">{message.error}</p>}
      {message.success && <p className="success" role="status">{message.success}</p>}
    </section>
  );
}
