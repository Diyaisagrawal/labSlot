import { useState } from 'react';
import { api } from '../api/client.js';

export default function AdminPanel({ selected, onChange }) {
  const [error, setError] = useState('');

  async function run(action) {
    setError('');
    try {
      await action();
      await onChange();
    } catch (err) {
      setError(err.message);
    }
  }

  function handleAdd(event) {
    event.preventDefault();
    const form = event.target;
    run(async () => {
      await api('/resources', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      form.reset();
    });
  }

  function handleDelete() {
    if (!window.confirm(`Delete "${selected.name}" and all its bookings?`)) return;
    run(() => api(`/resources/${selected._id}`, { method: 'DELETE' }));
  }

  return (
    <section className="card stack">
      <h2>Manage resources</h2>
      <form className="stack" onSubmit={handleAdd}>
        <input name="name" aria-label="Name" placeholder="Name" required minLength={2} maxLength={80} />
        <input name="location" aria-label="Location" placeholder="Location" required minLength={2} maxLength={80} />
        <input name="description" aria-label="Description" placeholder="Description (optional)" maxLength={300} />
        <button>Add resource</button>
      </form>
      {selected && (
        <button className="secondary" onClick={handleDelete}>
          Delete “{selected.name}”
        </button>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
